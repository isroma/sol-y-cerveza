import type { Env } from './env.ts'
import { clientIp, json } from './http.ts'
import {
  DAILY_LIMIT,
  EVENT_RETENTION_HOURS,
  isLocalRequest,
  isTestSecret,
  limitHit,
  NETWORK_DAILY_LIMIT,
  saltUsable,
  turnstilePassed,
  VENUE_HOURLY_LIMIT,
  voterKeys,
} from './logic.ts'
import type { LatLon } from '../../web/src/data/geo.ts'
import type { LeafOffSeen } from './sun.ts'
import { isRecord } from './parse.ts'

let venues: {
  ids: Map<string, LatLon>
  seen: LeafOffSeen
  until: number
} | null = null

/** A record's venue position, or NaN when it has none (never within range of anything). */
function positionOf(record: Record<string, unknown>): LatLon {
  const venue = record['venue']
  if (!isRecord(venue)) return { lat: NaN, lon: NaN }
  const { lat, lon } = venue
  return typeof lat === 'number' && typeof lon === 'number'
    ? { lat, lon }
    : { lat: NaN, lon: NaN }
}

const textOrNull = (value: unknown): string | null =>
  typeof value === 'string' ? value : null

/** Venue ids in the published data and each venue's position, cached for an hour per isolate. */
export async function knownVenues(env: Env): Promise<Map<string, LatLon>> {
  if (venues && venues.until > Date.now()) return venues.ids
  const response = await fetch(env.TERRACES_URL, { cf: { cacheTtl: 3600 } })
  if (!response.ok) throw new Error(`terraces.json: HTTP ${response.status}`)
  const data: unknown = await response.json()
  const file = isRecord(data) ? data : {}
  const records = Array.isArray(file['terraces']) ? file['terraces'] : []
  const ids = new Map<string, LatLon>()
  for (const record of records)
    if (isRecord(record) && typeof record['id'] === 'string')
      ids.set(record['id'], positionOf(record))
  venues = {
    ids,
    seen: {
      leaf_off_from: textOrNull(file['leaf_off_from']),
      leaf_off_until: textOrNull(file['leaf_off_until']),
    },
    until: Date.now() + 3600_000,
  }
  return ids
}

/** The leaf-off dates in the published data (from the same cached fetch as knownVenues). */
export async function leafOffSeen(env: Env): Promise<LeafOffSeen> {
  await knownVenues(env)
  return venues?.seen ?? {}
}

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  )
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Whether the request's Turnstile `token` passes, issued by the widget's `action`. */
export async function turnstileOk(
  env: Env,
  request: Request,
  { token, action }: { token: string; action: string },
): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET ?? ''
  const testSecret = isTestSecret(secret)
  if (testSecret && !isLocalRequest(request.url)) {
    console.error(
      'TURNSTILE_SECRET is a test secret on a deployed Worker: failing verification',
    )
    return false
  }
  const form = new FormData()
  form.append('secret', secret)
  form.append('response', token)
  form.append('remoteip', clientIp(request))
  const response = await fetch(
    'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    {
      method: 'POST',
      body: form,
    },
  )
  const result: unknown = await response.json()
  return turnstilePassed(result, {
    allowedOrigins: env.ALLOWED_ORIGINS,
    testSecret,
    expectedAction: action,
  })
}

export const LIMIT_MESSAGES = {
  voter: 'too many suggestions today',
  network: 'too many suggestions from this network today',
  venue: 'too many suggestions for this venue right now, try later',
} as const

/** IP_SALT, or the 503 to send when it is unset or too short to hash addresses with. */
export function ipSalt(env: Env): string | Response {
  if (saltUsable(env.IP_SALT)) return env.IP_SALT
  console.error('IP_SALT is unset or too short: refusing to hash addresses')
  return json({ error: 'not configured' }, 503)
}

/** Who writes a row and when; the owner's own rows are stored accepted. */
export type Author = {
  voterHash: string
  netHash: string
  now: number
  byOwner: boolean
}

/** A visitor as the author of what their request writes, now. */
export async function visitor(salt: string, request: Request): Promise<Author> {
  return {
    ...(await identity(salt, clientIp(request))),
    now: Date.now(),
    byOwner: false,
  }
}

/** The salted voter and network hashes of a request's address. */
export async function identity(
  salt: string,
  ip: string,
): Promise<{ voterHash: string; netHash: string }> {
  const keys = voterKeys(ip)
  return {
    voterHash: await sha256(`${salt}:${keys.voter}`),
    netHash: await sha256(`${salt}:net:${keys.network}`),
  }
}

/**
 * Takes `parts` events (one per suggestion or report) from the voter's,
 * network's and venue key's allowance, or returns the 429 to send when that
 * would break a cap. The check and the inserts are one statement, so parallel requests can't all read the counts before any of
 * them is logged. It runs after a request is validated and before its writes,
 * so a refused or invalid request takes nothing.
 */
export async function takeAllowance(
  env: Env,
  { voterHash, netHash, now }: Author,
  { venueKey, parts }: { venueKey: string; parts: number },
): Promise<Response | null> {
  const dayAgo = new Date(now - 86400_000).toISOString()
  const hourAgo = new Date(now - 3600_000).toISOString()
  const pruneBefore = new Date(
    now - EVENT_RETENTION_HOURS * 3600_000,
  ).toISOString()
  const [taken] = await env.DB.batch([
    env.DB.prepare(
      `WITH RECURSIVE part(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM part WHERE n < ?5)
       INSERT INTO suggestion_events (voter_hash, net_hash, venue_id, at)
       SELECT ?1, ?2, ?3, ?4 FROM part
       WHERE (SELECT COUNT(*) FROM suggestion_events WHERE voter_hash = ?1 AND at >= ?6) + ?5 <= ?8
         AND (SELECT COUNT(*) FROM suggestion_events WHERE net_hash = ?2 AND at >= ?6) + ?5 <= ?9
         AND (SELECT COUNT(*) FROM suggestion_events WHERE venue_id = ?3 AND at >= ?7) + ?5 <= ?10`,
    ).bind(
      voterHash,
      netHash,
      venueKey,
      new Date(now).toISOString(),
      parts,
      dayAgo,
      hourAgo,
      DAILY_LIMIT,
      NETWORK_DAILY_LIMIT,
      VENUE_HOURLY_LIMIT,
    ),
    env.DB.prepare('DELETE FROM suggestion_events WHERE at < ?').bind(
      pruneBefore,
    ),
  ])
  if (taken?.meta.changes) return null
  const counts = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM suggestion_events WHERE voter_hash = ?1 AND at >= ?4) AS voter,
       (SELECT COUNT(*) FROM suggestion_events WHERE net_hash = ?2 AND at >= ?4) AS network,
       (SELECT COUNT(*) FROM suggestion_events WHERE venue_id = ?3 AND at >= ?5) AS venue`,
  )
    .bind(voterHash, netHash, venueKey, dayAgo, hourAgo)
    .first<{ voter: number; network: number; venue: number }>()
  const hit =
    limitHit(counts ?? { voter: 0, network: 0, venue: 0 }, parts) ?? 'voter'
  return json({ error: LIMIT_MESSAGES[hit] }, 429, {
    'Retry-After': hit === 'venue' ? '3600' : '86400',
  })
}
