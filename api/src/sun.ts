/**
 * Pure rules of sun and shade reports (issue #364, ADR-0012; #527, ADR-0014):
 * where the sun is when a visitor says it is on a terrace (or that the terrace
 * is in shade), and how reports become horizon corrections.
 *
 * A report made with the sun at azimuth A and altitude H says the terrace's
 * horizon near A is below H. A correction caps the horizon bins within
 * SUN_SPREAD_DEGREES of A at H - SUN_MARGIN_DEGREES, in the season the report
 * was made in; the app uses the lower of the model's horizon and the cap.
 * A shade report at H says the horizon near A is at least H: it floors the
 * bins within SHADE_SPREAD_DEGREES at H, rounded up; caps win over floors.
 */
import { getPosition } from 'suncalc'
import type { LatLon } from '../../web/src/data/geo.ts'
import { madridDate } from './logic.ts'
import { compareText } from './parse.ts'

/** Distinct networks that must report sun in a slice of sky before it is served. */
export const SUN_THRESHOLD = 3
/** A report counts for the horizon bins this many degrees either side of the sun. */
export const SUN_SPREAD_DEGREES = 5
/** A shade report counts only this many degrees either side of the sun (ADR-0014). */
export const SHADE_SPREAD_DEGREES = 2
/** The cap sits this far below the sun's altitude, so it holds as the sun's path drops. */
export const SUN_MARGIN_DEGREES = 2
/** Reports, and the owner's rejections, stop counting after this. */
export const SUN_WINDOW_DAYS = 365
/** Below this altitude (degrees) a sun report is refused: "sun is down". */
export const MIN_SUN_ALTITUDE = 2

/**
 * The leaf-off period, by Madrid date: from the day Sentinel-2 saw the
 * deciduous crowns bare this autumn (`leaf_off_from` in the published
 * terraces.json) until the first day it saw them in leaf (`leaf_off_until`),
 * else from 1 December until 15 April, both inclusive. Mirrors LEAF_OFF,
 * LEAF_OFF_SEEN and isLeafOff in web/src/sun/leafOff.ts (ADR-0007, #526),
 * kept apart so the Worker doesn't import the app (sun.test.ts checks the two
 * stay the same).
 */
export const LEAF_OFF = { from: '12-01', until: '04-15' } as const
export const LEAF_OFF_SEEN = { from: '10-01', until: '03-01' } as const

/** The dates Sentinel-2 saw, as terraces.json has them (YYYY-MM-DD). */
export type LeafOffSeen = {
  leaf_off_from?: string | null | undefined
  leaf_off_until?: string | null | undefined
}

const DATE = /^(\d{4})-(\d{2}-\d{2})$/

function within(
  day: string | null | undefined,
  earliest: string,
  latest: string,
): string | null {
  if (!day || !DATE.test(day)) return null
  return day >= earliest && day <= latest ? day : null
}

/** True when `date` (YYYY-MM-DD, Madrid) is inside the leaf-off period, as isLeafOff in the app. */
export function isLeafOff(date: string, seen: LeafOffSeen = {}): boolean {
  const match = DATE.exec(date)
  if (!match) return false
  const year = Number(match[1])
  const autumn = (match[2] ?? '') >= '07-01' ? year : year - 1
  const spring = autumn + 1
  const latestStart = `${autumn}-${LEAF_OFF.from}`
  const latestEnd = `${spring}-${LEAF_OFF.until}`
  const start =
    within(
      seen.leaf_off_from,
      `${autumn}-${LEAF_OFF_SEEN.from}`,
      latestStart,
    ) ?? latestStart
  const end = within(
    seen.leaf_off_until,
    `${spring}-${LEAF_OFF_SEEN.until}`,
    latestEnd,
  )
  return date >= start && (end === null ? date <= latestEnd : date < end)
}

/**
 * The sun's position in degrees (compass azimuth in [0, 360), refraction-corrected
 * altitude), as sunPosition in web/src/sun/sunState.ts computes it with the same
 * suncalc.
 */
export function sunPosition(
  instant: Date,
  location: LatLon,
): { azimuth: number; altitude: number } {
  const { altitude, azimuth } = getPosition(instant, location.lat, location.lon)
  return { azimuth, altitude }
}

/** Horizon bin for a compass azimuth: bin i covers [i - 0.5°, i + 0.5°), as in the app. */
export function horizonBin(azimuth: number): number {
  return ((Math.round(azimuth) % 360) + 360) % 360
}

/** The cap for a sighting at `altitude` degrees, in tenths of a degree: margin off, floored. */
export function capTenths(altitude: number): number {
  // The epsilon keeps 27.1 - 2 from flooring to 250 through binary rounding.
  return Math.max(0, Math.floor((altitude - SUN_MARGIN_DEGREES) * 10 + 1e-9))
}

/** A sun report ("the sun is on this terrace now") or a shade report. */
export type SkyKind = 'sun' | 'shade'

/** The floor for shade seen at `altitude` degrees, in tenths of a degree: rounded up, at most 90°. */
export function floorTenths(altitude: number): number {
  // The epsilon keeps 27.1 from rounding up to 272 through binary rounding.
  return Math.min(900, Math.max(0, Math.ceil(altitude * 10 - 1e-9)))
}

const spreadOf = (kind: SkyKind) =>
  kind === 'shade' ? SHADE_SPREAD_DEGREES : SUN_SPREAD_DEGREES

/** A row's kind; rows from before #527 (and tests) have none and are sun reports. */
const kindOf = (row: { kind?: string }): SkyKind =>
  row.kind === 'shade' ? 'shade' : 'sun'

export type Sighting = {
  azimuth: number
  altitude: number
  bin: number
  leafOff: boolean
}

/**
 * Where the sun is at `now` seen from a venue at `position`, or why a sun
 * report there is refused: the venue has no position, or the sun is below
 * MIN_SUN_ALTITUDE. The season is that of the Madrid date of `now`, going by
 * the leaf-off dates the published data carries (`seen`).
 */
export function sighting(
  position: LatLon | undefined,
  now: Date,
  seen: LeafOffSeen = {},
): { ok: true; value: Sighting } | { ok: false; error: string } {
  if (
    !position ||
    !Number.isFinite(position.lat) ||
    !Number.isFinite(position.lon)
  )
    return { ok: false, error: 'venue has no position' }
  const { azimuth, altitude } = sunPosition(now, position)
  if (!(altitude >= MIN_SUN_ALTITUDE))
    return { ok: false, error: 'sun is down' }
  return {
    ok: true,
    value: {
      azimuth,
      altitude,
      bin: horizonBin(azimuth),
      leafOff: isLeafOff(madridDate(now), seen),
    },
  }
}

/** A sun_reports row as the queries read it. */
export type SunRow = {
  id: number
  venue_id: string
  azimuth: number
  altitude: number
  leaf_off: number
  net_hash: string
  created_at: string
  status: string
  /** 'sun' or 'shade'; missing is 'sun'. */
  kind?: string
}

/** A sun_rejections or shade_rejections row: a slice the owner rejected. */
export type RejectionRow = {
  venue_id: string
  leaf_off: number
  bin: number
  rejected_at: string
  /** Which table it came from: 'sun' or 'shade'; missing is 'sun'. */
  kind?: string
}

/** One run of GET /v1/sun. */
export type SunCorrection = {
  venueId: string
  leafOff: boolean
  /** Inclusive horizon bins; a run across north has from > to. */
  from: number
  to: number
  /** The cap in tenths of a degree, margin already off (for shade, the floor). */
  altitude: number
  confirmed: boolean
  /** Distinct networks behind the run. */
  reporters: number
  /** The newest report behind the run. */
  last: string
}

/** One venue and season of the admin's queue (GET /v1/admin/sun). */
export type SunQueueEntry = {
  ids: number[]
  venueId: string
  leafOff: boolean
  kind: SkyKind
  sightings: { id: number; azimuth: number; altitude: number; at: string }[]
  reporters: number
  /** Some of these reports are behind a consensus GET /v1/sun serves. */
  shown: boolean
  last: string
}

/** One report of GET /v1/admin/sun/accepted, for the admin's sun_corrections.csv. */
export type AcceptedSun = {
  id: number
  venueId: string
  leafOff: boolean
  kind: SkyKind
  /** Degrees, 1 decimal. */
  azimuth: number
  altitude: number
  at: string
}

/** A bin's cap and the reports behind it. */
type BinCap = { cap: number; rows: SunRow[] }

function since(now: number): string {
  return new Date(now - SUN_WINDOW_DAYS * 86400_000).toISOString()
}

const seasonKey = (venueId: string, leafOff: number, kind: SkyKind) =>
  `${venueId}|${leafOff ? 1 : 0}|${kind}`

function groupBySeason<
  T extends { venue_id: string; leaf_off: number; kind?: string },
>(rows: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const key = seasonKey(row.venue_id, row.leaf_off, kindOf(row))
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return groups
}

/** The reports within the spread of each bin (index 0..359). */
function rowsPerBin(rows: readonly SunRow[], kind: SkyKind): SunRow[][] {
  const spread = spreadOf(kind)
  const bins: SunRow[][] = Array.from({ length: 360 }, () => [])
  for (const row of rows) {
    const centre = horizonBin(row.azimuth)
    for (let d = -spread; d <= spread; d++)
      bins[(centre + d + 360) % 360]?.push(row)
  }
  return bins
}

/**
 * Each network once, most cautious first: for sun its lowest altitude, lowest
 * first; for shade its highest, highest first. The n-th is then the level at
 * least n networks support.
 */
function perNetwork(rows: readonly SunRow[], kind: SkyKind): number[] {
  const sun = kind === 'sun'
  const best = new Map<string, number>()
  for (const row of rows) {
    const current = best.get(row.net_hash)
    if (
      current === undefined ||
      (sun ? row.altitude < current : row.altitude > current)
    )
      best.set(row.net_hash, row.altitude)
  }
  return [...best.values()].sort((a, b) => (sun ? a - b : b - a))
}

const tenths = (kind: SkyKind, altitude: number) =>
  kind === 'sun' ? capTenths(altitude) : floorTenths(altitude)

/**
 * Visitor consensus for one venue and season: in each bin not blocked by a
 * rejection, with SUN_THRESHOLD networks or more reporting within the spread,
 * the cap at the SUN_THRESHOLD-th lowest altitude (the level that many
 * networks support).
 */
function consensusBins(
  rows: readonly SunRow[],
  blocked: ReadonlySet<number>,
  kind: SkyKind,
): (BinCap | null)[] {
  return rowsPerBin(rows, kind).map((inSpread, bin) => {
    if (blocked.has(bin)) return null
    const altitude = perNetwork(inSpread, kind)[SUN_THRESHOLD - 1]
    return altitude === undefined
      ? null
      : { cap: tenths(kind, altitude), rows: inSpread }
  })
}

/** Accepted reports for one venue and season: one is enough, the most cautious one sets the level. */
function confirmedBins(
  rows: readonly SunRow[],
  kind: SkyKind,
): (BinCap | null)[] {
  return rowsPerBin(rows, kind).map((inSpread) => {
    const altitude = perNetwork(inSpread, kind)[0]
    return altitude === undefined
      ? null
      : { cap: tenths(kind, altitude), rows: inSpread }
  })
}

type Run = { from: number; to: number; cap: number; rows: SunRow[] }

/** Adjacent bins with the same cap as runs; a run that crosses north is one run. */
function runs(bins: readonly (BinCap | null)[]): Run[] {
  const found: Run[] = []
  let current: Run | null = null
  bins.forEach((bin, i) => {
    if (bin && current && current.cap === bin.cap && current.to === i - 1) {
      current.to = i
      current.rows.push(...bin.rows)
      return
    }
    current = bin ? { from: i, to: i, cap: bin.cap, rows: [...bin.rows] } : null
    if (current) found.push(current)
  })
  const first = found[0]
  const last = found.at(-1)
  if (
    first &&
    last &&
    first !== last &&
    first.from === 0 &&
    last.to === 359 &&
    first.cap === last.cap
  ) {
    found.shift()
    last.to = first.to
    last.rows.push(...first.rows)
  }
  return found
}

function correction(
  {
    venueId,
    leafOff,
    confirmed,
  }: Pick<SunCorrection, 'venueId' | 'leafOff' | 'confirmed'>,
  run: Run,
): SunCorrection {
  return {
    venueId,
    leafOff,
    from: run.from,
    to: run.to,
    altitude: run.cap,
    confirmed,
    reporters: new Set(run.rows.map((r) => r.net_hash)).size,
    last: run.rows.reduce((a, r) => (r.created_at > a ? r.created_at : a), ''),
  }
}

/** The bins the owner's rejections block, per venue and season. */
function blockedBins(
  rejections: readonly RejectionRow[],
  now: number,
): Map<string, Set<number>> {
  const from = since(now)
  const blocked = new Map<string, Set<number>>()
  for (const rejection of rejections) {
    if (rejection.rejected_at < from) continue
    const kind = kindOf(rejection)
    const key = seasonKey(rejection.venue_id, rejection.leaf_off, kind)
    const bins = blocked.get(key) ?? new Set<number>()
    const spread = spreadOf(kind)
    for (let d = -spread; d <= spread; d++)
      bins.add((rejection.bin + d + 360) % 360)
    blocked.set(key, bins)
  }
  return blocked
}

/** The consensus bins of each venue and season, from reports in the window. */
function consensusBySeason(
  rows: readonly SunRow[],
  rejections: readonly RejectionRow[],
  now: number,
): Map<string, (BinCap | null)[]> {
  const from = since(now)
  const blocked = blockedBins(rejections, now)
  const live = rows.filter(
    (r) => r.status !== 'rejected' && r.created_at >= from,
  )
  const result = new Map<string, (BinCap | null)[]>()
  for (const [key, group] of groupBySeason(live))
    result.set(
      key,
      consensusBins(
        group,
        blocked.get(key) ?? new Set(),
        kindOf(group[0] ?? {}),
      ),
    )
  return result
}

/**
 * GET /v1/sun: per venue and season, runs of visitor consensus (`confirmed:
 * false`) and of accepted reports (`confirmed: true`), from reports in the
 * last SUN_WINDOW_DAYS: the caps of sun reports, or with `kind` 'shade' the
 * floors of shade reports. Sorted by venueId, leafOff, confirmed, from.
 */
export function sunCorrections(
  { rows, rejections }: SunState,
  now: number,
  kind: SkyKind = 'sun',
): SunCorrection[] {
  return [
    ...consensusRuns({ rows, rejections }, now, kind),
    ...confirmedRuns(rows, now, kind),
  ].sort(
    (a, b) =>
      compareText(a.venueId, b.venueId) ||
      Number(a.leafOff) - Number(b.leafOff) ||
      Number(a.confirmed) - Number(b.confirmed) ||
      a.from - b.from,
  )
}

/** Every report not rejected and the standing rejections: what the rules read. */
export type SunState = {
  rows: readonly SunRow[]
  rejections: readonly RejectionRow[]
}

/** Visitor consensus runs of one kind. */
function consensusRuns(
  { rows, rejections }: SunState,
  now: number,
  kind: SkyKind,
): SunCorrection[] {
  return [...consensusBySeason(rows, rejections, now)].flatMap(
    ([key, bins]) => {
      const [venueId = '', season, keyKind] = key.split('|')
      if (keyKind !== kind) return []
      const head = { venueId, leafOff: season === '1', confirmed: false }
      return runs(bins).map((run) => correction(head, run))
    },
  )
}

/** Runs of accepted reports of one kind, in the window. */
function confirmedRuns(
  rows: readonly SunRow[],
  now: number,
  kind: SkyKind,
): SunCorrection[] {
  const from = since(now)
  const accepted = rows.filter(
    (r) =>
      r.status === 'accepted' && r.created_at >= from && kindOf(r) === kind,
  )
  return [...groupBySeason(accepted).values()].flatMap((group) => {
    const head = {
      venueId: group[0]?.venue_id ?? '',
      leafOff: Boolean(group[0]?.leaf_off),
      confirmed: true,
    }
    return runs(confirmedBins(group, kind)).map((run) => correction(head, run))
  })
}

const oneDecimal = (degrees: number) => Math.round(degrees * 10) / 10

/**
 * GET /v1/admin/sun/accepted: every accepted report (visitors' and the
 * owner's) in the last SUN_WINDOW_DAYS, sorted by id, degrees to 1 decimal.
 */
export function acceptedSun(
  rows: readonly SunRow[],
  now: number,
): AcceptedSun[] {
  const from = since(now)
  return rows
    .filter((r) => r.status === 'accepted' && r.created_at >= from)
    .sort((a, b) => a.id - b.id)
    .map((r) => ({
      id: r.id,
      venueId: r.venue_id,
      leafOff: Boolean(r.leaf_off),
      kind: kindOf(r),
      azimuth: oneDecimal(r.azimuth),
      altitude: oneDecimal(r.altitude),
      at: r.created_at,
    }))
}

/**
 * The admin's queue: pending reports, one entry per venue, season and kind, most
 * reporters (distinct networks) first, then newest. `rows` are every report
 * not rejected, so `shown` can tell which pending ones are behind a consensus
 * GET /v1/sun serves.
 */
export function sunQueue(
  rows: readonly SunRow[],
  rejections: readonly RejectionRow[],
  now: number,
): SunQueueEntry[] {
  const consensus = consensusBySeason(rows, rejections, now)
  const pending = rows.filter((r) => r.status === 'pending')
  const entries: SunQueueEntry[] = []
  for (const [key, group] of groupBySeason(pending)) {
    const bins = consensus.get(key) ?? []
    const sorted = [...group].sort((a, b) => a.id - b.id)
    entries.push({
      ids: sorted.map((r) => r.id),
      venueId: sorted[0]?.venue_id ?? '',
      leafOff: Boolean(sorted[0]?.leaf_off),
      kind: kindOf(sorted[0] ?? {}),
      sightings: sorted.map((r) => ({
        id: r.id,
        azimuth: oneDecimal(r.azimuth),
        altitude: oneDecimal(r.altitude),
        at: r.created_at,
      })),
      reporters: new Set(sorted.map((r) => r.net_hash)).size,
      shown: sorted.some((r) => bins.some((bin) => bin?.rows.includes(r))),
      last: sorted.reduce((a, r) => (r.created_at > a ? r.created_at : a), ''),
    })
  }
  return entries.sort(
    (a, b) =>
      b.reporters - a.reporters ||
      compareText(b.last, a.last) ||
      compareText(a.venueId, b.venueId) ||
      Number(a.leafOff) - Number(b.leafOff) ||
      compareText(a.kind, b.kind),
  )
}
