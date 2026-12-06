/**
 * Pure rules of venue reports from visitors: validation and the admin queue.
 * `move`, `closed`, `add` (#201); `terrace` yes/no and `pin`, where the
 * terrace is (#210, ADR-0009).
 */
import {
  BADAJOZ_BBOX,
  cleanVenueName,
  VENUE_ID,
  type LatLon,
} from '../../web/src/data/geo.ts'
import {
  compareText,
  fail,
  isIntIn,
  isRecord,
  isToken,
  type Parsed,
} from './parse.ts'

/** The Turnstile action the app's report widget declares. */
export const REPORT_TURNSTILE_ACTION = 'report'
/**
 * The rate-limit venue key an `add` counts against (it has no venue yet): its
 * position's cell, rounded to 2 decimals (about 1 km), so missing-venue reports
 * in one part of town don't use up every other part's hourly cap. Never a venue
 * id, which always has a source prefix (`osm:` and so on).
 */
export function newVenueKey({ lat, lon }: LatLon): string {
  return `new:${lat.toFixed(2)},${lon.toFixed(2)}`
}
/** A `move` is a correction, not a relocation: at most this far from the published position. */
export const MAX_MOVE_METRES = 500
/** A terrace sits by its venue: a `pin` at most this far from the published venue position. */
export const MAX_PIN_METRES = 150
/**
 * Removes the voter's pending report of one kind for a venue, before its
 * replacement goes in (binds: kind, venue id, voter hash; never an `add`).
 * `kind != 'add'` repeats the condition of the partial unique index
 * `venue_reports_one_open`, so SQLite can use it: without it the statement
 * reads every pending report.
 */
export const DELETE_OPEN_REPORT = `DELETE FROM venue_reports
  WHERE status = 'pending' AND kind != 'add'
    AND kind = ? AND venue_id = ? AND voter_hash = ?`
export const VENUE_KINDS = [
  'bar',
  'pub',
  'cafe',
  'restaurant',
  'biergarten',
] as const

export type VenueKind = (typeof VENUE_KINDS)[number]

export type Report =
  | { kind: 'move'; venueId: string; lat: number; lon: number }
  | { kind: 'closed'; venueId: string }
  | {
      kind: 'add'
      name: string
      venueKind: VenueKind
      terrace: boolean
      lat: number
      lon: number
    }
  | { kind: 'terrace'; venueId: string; terrace: boolean }
  | { kind: 'pin'; venueId: string; lat: number; lon: number }

/** How far a report's position may be from the published venue, or null when it has none to check. */
export function maxDistance(report: Report): number | null {
  if (report.kind === 'move') return MAX_MOVE_METRES
  if (report.kind === 'pin') return MAX_PIN_METRES
  return null
}

function isVenueKind(value: unknown): value is VenueKind {
  return VENUE_KINDS.some((kind) => kind === value)
}

function coordinate(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !(value >= min && value <= max)) return null
  return Math.round(value * 1e6) / 1e6
}

type Fields = Record<string, unknown>

/** A report's position inside Badajoz, or which coordinate is invalid. */
function point(fields: Fields): LatLon | 'lat' | 'lon' {
  const lat = coordinate(fields['lat'], BADAJOZ_BBOX.south, BADAJOZ_BBOX.north)
  if (lat === null) return 'lat'
  const lon = coordinate(fields['lon'], BADAJOZ_BBOX.west, BADAJOZ_BBOX.east)
  return lon === null ? 'lon' : { lat, lon }
}

/** A missing venue's name: 2 to 60 characters after cleaning, and no links. */
function venueName(value: unknown): string | null {
  const name = typeof value === 'string' ? cleanVenueName(value) : ''
  const valid = name.length >= 2 && name.length <= 60 && !/http|www/i.test(name)
  return valid ? name : null
}

type ReportKind = Report['kind']
const REPORT_KINDS: readonly ReportKind[] = [
  'move',
  'closed',
  'add',
  'terrace',
  'pin',
]
const isReportKind = (value: unknown): value is ReportKind =>
  REPORT_KINDS.some((kind) => kind === value)

/** Each kind's report from the body's fields, or the name of the first invalid field. */
const BUILD: {
  [K in ReportKind]: (
    fields: Fields,
    venueId: string,
  ) => Extract<Report, { kind: K }> | string
} = {
  closed: (_fields, venueId) => ({ kind: 'closed', venueId }),
  terrace: (fields, venueId) => {
    const terrace = fields['terrace']
    return typeof terrace === 'boolean'
      ? { kind: 'terrace', venueId, terrace }
      : 'terrace'
  },
  move: (fields, venueId) => {
    const at = point(fields)
    return typeof at === 'string' ? at : { kind: 'move', venueId, ...at }
  },
  pin: (fields, venueId) => {
    const at = point(fields)
    return typeof at === 'string' ? at : { kind: 'pin', venueId, ...at }
  },
  add: (fields) => {
    const at = point(fields)
    if (typeof at === 'string') return at
    const name = venueName(fields['name'])
    if (name === null) return 'name'
    const { venueKind, terrace } = fields
    if (!isVenueKind(venueKind)) return 'venueKind'
    if (typeof terrace !== 'boolean') return 'terrace'
    return { kind: 'add', name, venueKind, terrace, ...at }
  },
}

/** The report and Turnstile token in a request body, or why it is invalid. */
export function parseReport(body: unknown): Parsed<Report> {
  if (!isRecord(body)) return fail('body')
  const { kind, venueId, token } = body
  if (!isReportKind(kind)) return fail('kind')
  const id = typeof venueId === 'string' ? venueId : ''
  if (kind !== 'add' && !VENUE_ID.test(id)) return fail('venueId')
  const report = BUILD[kind](body, id)
  if (typeof report === 'string') return fail(report)
  return isToken(token) ? { ok: true, value: report, token } : fail('token')
}

/** A row of `venue_reports`, as the admin query reads it. */
export type ReportRow = {
  id: number
  kind: string
  venue_id: string
  name: string
  venue_kind: string
  lat: number | null
  lon: number | null
  terrace: number | null
  net_hash: string
  created_at: string
  /** 1 for the owner's own change, which the admin applies without review. */
  by_owner: number
}

export type QueueEntry =
  | {
      ids: number[]
      kind: 'closed'
      venueId: string
      reporters: number
      last: string
      /** Includes the owner's own change: the admin applies it without review. */
      owner: boolean
    }
  | {
      ids: number[]
      kind: 'move' | 'pin'
      venueId: string
      lat: number
      lon: number
      reporters: number
      last: string
      /** Includes the owner's own change: the admin applies it without review. */
      owner: boolean
    }
  | {
      ids: number[]
      kind: 'add'
      name: string
      venueKind: string
      terrace: boolean
      lat: number
      lon: number
      reporters: number
      last: string
      /** Includes the owner's own change: the admin applies it without review. */
      owner: boolean
    }
  | {
      ids: number[]
      kind: 'terrace'
      venueId: string
      terrace: boolean
      reporters: number
      last: string
      /** Includes the owner's own change: the admin applies it without review. */
      owner: boolean
    }

type Group = { ids: number[]; nets: Set<string>; last: string; owner: boolean }

/** The group under `key`, started from `fresh` when new. */
function groupFor<G>(groups: Map<string, G>, key: string, fresh: () => G): G {
  const group = groups.get(key) ?? fresh()
  groups.set(key, group)
  return group
}

/** Adds a row to a group. */
function join(group: Group, row: ReportRow): void {
  group.ids.push(row.id)
  group.nets.add(row.net_hash)
  if (row.created_at > group.last) group.last = row.created_at
  if (row.by_owner === 1) group.owner = true
}

const emptyGroup = (): Group => ({
  ids: [],
  nets: new Set(),
  last: '',
  owner: false,
})

/** What a group of rows adds to every entry: its ids, reporters, newest row and owner flag. */
const summary = (group: Group) => ({
  ids: group.ids.sort((a, b) => a - b),
  reporters: group.nets.size,
  last: group.last,
  owner: group.owner,
})

/** A `move`, `pin` or `add` row as its own entry. */
function single(row: ReportRow): QueueEntry | null {
  const base = {
    ids: [row.id],
    lat: row.lat ?? 0,
    lon: row.lon ?? 0,
    reporters: 1,
    last: row.created_at,
    owner: row.by_owner === 1,
  }
  if (row.kind === 'move' || row.kind === 'pin')
    return { ...base, kind: row.kind, venueId: row.venue_id }
  if (row.kind !== 'add') return null
  const { name, venue_kind: venueKind } = row
  return { ...base, kind: 'add', name, venueKind, terrace: row.terrace === 1 }
}

/** The owner's changes first (the admin applies them as it loads), then most reporters, then newest. */
const queueOrder = (a: QueueEntry, b: QueueEntry): number =>
  Number(b.owner) - Number(a.owner) ||
  b.reporters - a.reporters ||
  compareText(b.last, a.last)

/**
 * The admin's review queue from pending rows: `closed` grouped per venue and
 * `terrace` per venue and answer (reporters = distinct networks, so the yes and
 * no counts both show), `move`, `pin` and `add` one entry per row; most
 * reporters first, then newest. Agreement only sorts the queue: nothing applies
 * by itself (ADR-0009), except that the admin applies the owner's changes, which
 * come first.
 */
export function reportQueue(rows: readonly ReportRow[]): QueueEntry[] {
  const closed = new Map<string, Group & { venueId: string }>()
  const answers = new Map<
    string,
    Group & { venueId: string; terrace: boolean }
  >()
  const entries: QueueEntry[] = []
  for (const row of rows) {
    const venueId = row.venue_id
    const terrace = row.terrace === 1
    if (row.kind === 'closed')
      join(
        groupFor(closed, venueId, () => ({ ...emptyGroup(), venueId })),
        row,
      )
    else if (row.kind === 'terrace') {
      const key = `${venueId}|${terrace}`
      const fresh = () => ({ ...emptyGroup(), venueId, terrace })
      join(groupFor(answers, key, fresh), row)
    } else {
      const entry = single(row)
      if (entry) entries.push(entry)
    }
  }
  for (const group of closed.values())
    entries.push({ ...summary(group), kind: 'closed', venueId: group.venueId })
  for (const group of answers.values())
    entries.push({
      ...summary(group),
      kind: 'terrace',
      venueId: group.venueId,
      terrace: group.terrace,
    })
  return entries.sort(queueOrder)
}

/** A resolution in a request body (`{ids, status}`), or null when it is invalid. */
export function parseResolution(
  body: unknown,
): { ids: number[]; status: 'accepted' | 'rejected' } | null {
  if (!isRecord(body)) return null
  const { ids, status } = body
  if (status !== 'accepted' && status !== 'rejected') return null
  const valid =
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.length <= 500 &&
    ids.every((id) => isIntIn(id, 1, Number.MAX_SAFE_INTEGER))
  return valid
    ? { ids: ids.filter((id) => typeof id === 'number'), status }
    : null
}
