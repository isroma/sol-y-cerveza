import {
  CHANGE_TURNSTILE_ACTION,
  parseChange,
  type Change,
} from '../changes.ts'
import type { Env } from '../env.ts'
import {
  ipSalt,
  knownVenues,
  leafOffSeen,
  takeAllowance,
  turnstileOk,
  visitor,
  type Author,
} from '../guard.ts'
import { json, jsonBody } from '../http.ts'
import { distanceMetres, type LatLon } from '../../../web/src/data/geo.ts'
import {
  DELETE_OPEN_REPORT,
  maxDistance,
  newVenueKey,
  parseReport,
  parseResolution,
  REPORT_TURNSTILE_ACTION,
  reportQueue,
  type Report,
  type ReportRow,
} from '../reports.ts'
import { suggestionWrite } from './prices.ts'
import { skySighting, sunWrites } from './sun.ts'
import type { Sighting } from '../sun.ts'

/**
 * Why a report about a published venue is refused (unknown venue, or a
 * position too far from it), or null.
 */
export function reportRefused(
  known: Map<string, LatLon>,
  value: Exclude<Report, { kind: 'add' }>,
): Response | null {
  const published = known.get(value.venueId)
  if (!published) return json({ error: 'unknown venue' }, 400)
  // A NaN position (a record without `venue`) is never within range.
  const limit = maxDistance(value)
  if (
    limit !== null &&
    'lat' in value &&
    !(distanceMetres(published, value) <= limit)
  )
    return json({ error: 'invalid position' }, 400)
  return null
}

/** Stores a report; it replaces the voter's pending one of the same kind for the venue. */
export function reportWrites(
  env: Env,
  value: Report,
  { voterHash, netHash, now, byOwner }: Author,
) {
  const venueId = value.kind === 'add' ? '' : value.venueId
  const replaced =
    value.kind === 'add'
      ? []
      : [
          env.DB.prepare(DELETE_OPEN_REPORT).bind(
            value.kind,
            venueId,
            voterHash,
          ),
        ]
  return [
    ...replaced,
    env.DB.prepare(
      `INSERT INTO venue_reports
         (kind, venue_id, name, venue_kind, lat, lon, terrace, voter_hash, net_hash, created_at, by_owner)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      value.kind,
      venueId,
      value.kind === 'add' ? value.name : '',
      value.kind === 'add' ? value.venueKind : '',
      'lat' in value ? value.lat : null,
      'lon' in value ? value.lon : null,
      'terrace' in value ? Number(value.terrace) : null,
      voterHash,
      netHash,
      new Date(now).toISOString(),
      Number(byOwner),
    ),
  ]
}

export async function report(request: Request, env: Env): Promise<Response> {
  const salt = ipSalt(env)
  if (typeof salt !== 'string') return salt
  const read = await jsonBody(request)
  if (read instanceof Response) return read
  const parsed = parseReport(read.body)
  if (!parsed.ok) return json({ error: `invalid ${parsed.error}` }, 400)
  const check = { token: parsed.token, action: REPORT_TURNSTILE_ACTION }
  if (!(await turnstileOk(env, request, check)))
    return json({ error: 'bot check failed' }, 403)
  const value = parsed.value
  const venueKey = value.kind === 'add' ? newVenueKey(value) : value.venueId
  if (value.kind !== 'add') {
    const refused = reportRefused(await knownVenues(env), value)
    if (refused) return refused
  }

  const author = await visitor(salt, request)
  const capped = await takeAllowance(env, author, { venueKey, parts: 1 })
  if (capped) return capped

  await env.DB.batch(reportWrites(env, value, author))
  return json({ ok: true }, 201)
}

/**
 * A parsed change checked against the published data: the venue exists, each
 * report's position is near it, and where the sun was for a sun or shade
 * report. The response that refuses it otherwise. Shared with the owner's
 * changes (routes/owner.ts).
 */
export async function checkChange(
  env: Env,
  { venueId, reports, sky }: Change,
  now: number,
): Promise<{ sun: Sighting | null } | Response> {
  const published = await knownVenues(env)
  if (!published.has(venueId)) return json({ error: 'unknown venue' }, 400)
  for (const value of reports) {
    const refused =
      value.kind === 'add' ? null : reportRefused(published, value)
    if (refused) return refused
  }
  if (!sky) return { sun: null }
  const sun = await skySighting({
    kind: sky,
    position: published.get(venueId),
    now,
    leafOff: await leafOffSeen(env),
  })
  return sun instanceof Response ? sun : { sun }
}

/** Everything one change writes, stored together or not at all. */
export function changeWrites(
  env: Env,
  { venueId, price, reports, sky }: Change,
  { sun, author }: { sun: Sighting | null; author: Author },
): D1PreparedStatement[] {
  return [
    ...(price ? [suggestionWrite(env, price, author)] : []),
    ...reports.flatMap((value) => reportWrites(env, value, author)),
    ...(sun && sky
      ? sunWrites(env, { venueId, value: sun, kind: sky }, author)
      : []),
  ]
}

/**
 * Everything a visitor suggests for one venue from the card's back (a price,
 * a move, closed, a terrace answer, a tables pin, sun or shade now) behind one
 * bot check, stored together or not at all. Each part counts towards the caps
 * as its own request would, and each report replaces the voter's open one of
 * its kind, as on POST /v1/reports.
 */
export async function change(request: Request, env: Env): Promise<Response> {
  const salt = ipSalt(env)
  if (typeof salt !== 'string') return salt
  const read = await jsonBody(request)
  if (read instanceof Response) return read
  const parsed = parseChange(read.body)
  if (!parsed.ok) return json({ error: `invalid ${parsed.error}` }, 400)
  const check = { token: parsed.token, action: CHANGE_TURNSTILE_ACTION }
  if (!(await turnstileOk(env, request, check)))
    return json({ error: 'bot check failed' }, 403)
  const value = parsed.value
  const checked = await checkChange(env, value, Date.now())
  if (checked instanceof Response) return checked

  const author = await visitor(salt, request)
  const parts =
    Number(value.price !== null) + value.reports.length + Number(!!checked.sun)
  const capped = await takeAllowance(env, author, {
    venueKey: value.venueId,
    parts,
  })
  if (capped) return capped
  await env.DB.batch(changeWrites(env, value, { sun: checked.sun, author }))
  return json({ ok: true }, 201)
}

export async function pendingReports(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT id, kind, venue_id, name, venue_kind, lat, lon, terrace, net_hash, created_at, by_owner
     FROM venue_reports WHERE status = 'pending'`,
  ).all<ReportRow>()
  return json({ reports: reportQueue(results) }, 200)
}

export async function resolveReports(
  request: Request,
  env: Env,
): Promise<Response> {
  const read = await jsonBody(request)
  if (read instanceof Response) return read
  const resolution = parseResolution(read.body)
  if (!resolution) return json({ error: 'invalid resolution' }, 400)
  const result = await env.DB.prepare(
    `UPDATE venue_reports SET status = ?
     WHERE status = 'pending' AND id IN (SELECT value FROM json_each(?))`,
  )
    .bind(resolution.status, JSON.stringify(resolution.ids))
    .run()
  return json({ updated: result.meta.changes }, 200)
}
