/**
 * POST /v1/changes: everything a visitor suggests for one venue from the
 * card's back, behind one Turnstile check. Each part is checked by the same
 * rules as its own endpoint (parseSuggestion, parseReport); `sun: true` is a
 * sun report and `shade: true` a shade report (sun.ts, ADR-0014), checked
 * against the sun's position (and, for shade, the weather) by the route.
 * `terrace` (yes/no) and `pin` (where the tables are) are the terrace reports
 * of ADR-0009 (#210); a pin with `terrace: false` contradicts itself.
 */
import { parseSuggestion, type Suggestion } from './logic.ts'
import { fail, isRecord, isToken, type Parsed } from './parse.ts'
import { parseReport, type Report } from './reports.ts'
import type { SkyKind } from './sun.ts'
import { VENUE_ID } from '../../web/src/data/geo.ts'

/** The Turnstile action the card back's widget declares. */
export const CHANGE_TURNSTILE_ACTION = 'change'

export type Change = {
  venueId: string
  price: Suggestion | null
  /** A move, closed, a terrace answer and/or a tables pin, as venue reports. */
  reports: Report[]
  /** "The sun is on this terrace now" (ADR-0012) or "ahora mismo hay sombra" (ADR-0014). */
  sky: SkyKind | null
}

type Fields = Record<string, unknown>

/** Field rules every change obeys, in order: the first broken one names the error. */
const FLAG_RULES: readonly (readonly [string, (fields: Fields) => boolean])[] =
  [
    ['closed', (f) => f['closed'] !== undefined && f['closed'] !== true],
    ['sun', (f) => f['sun'] !== undefined && f['sun'] !== true],
    ['shade', (f) => f['shade'] !== undefined && f['shade'] !== true],
    ['sun and shade', (f) => f['sun'] === true && f['shade'] === true],
    [
      'terrace',
      (f) => f['terrace'] !== undefined && typeof f['terrace'] !== 'boolean',
    ],
    // Tables at a spot on a venue with no terrace: refused, not guessed at.
    [
      'pin with no terrace',
      (f) => f['pin'] !== undefined && f['terrace'] === false,
    ],
  ]

/**
 * The parts that are venue reports (parseReport), in order: when each is
 * present, the fields it adds to the report (null when the part itself is
 * malformed), and the prefix of its errors.
 */
const REPORT_PARTS: readonly {
  kind: 'move' | 'closed' | 'terrace' | 'pin'
  present: (value: unknown) => boolean
  fields: (value: unknown) => Fields | null
  prefix: string
}[] = [
  {
    kind: 'move',
    present: (v) => v !== undefined,
    fields: (v) => (isRecord(v) ? v : null),
    prefix: 'move ',
  },
  {
    kind: 'closed',
    present: (v) => v === true,
    fields: () => ({}),
    prefix: '',
  },
  {
    kind: 'terrace',
    present: (v) => typeof v === 'boolean',
    fields: (v) => ({ terrace: v }),
    prefix: '',
  },
  {
    kind: 'pin',
    present: (v) => v !== undefined,
    fields: (v) => (isRecord(v) ? v : null),
    prefix: 'pin ',
  },
]

/** The price part (parseSuggestion), none, or why it is invalid. */
function pricePart(
  price: unknown,
  venueId: string,
  token: string,
): Suggestion | null | string {
  if (price === undefined) return null
  if (!isRecord(price)) return 'price'
  const parsed = parseSuggestion({ ...price, venueId, token })
  return parsed.ok ? parsed.value : `price ${parsed.error}`
}

/** The venue reports in the body, or why one is invalid. */
function reportParts(
  fields: Fields,
  venueId: string,
  token: string,
): Report[] | string {
  const reports: Report[] = []
  for (const part of REPORT_PARTS) {
    const value = fields[part.kind]
    if (!part.present(value)) continue
    const extra = part.fields(value)
    if (extra === null) return part.kind
    const parsed = parseReport({ ...extra, kind: part.kind, venueId, token })
    if (!parsed.ok) return part.prefix + parsed.error
    reports.push(parsed.value)
  }
  return reports
}

function skyOf(fields: Fields): SkyKind | null {
  if (fields['sun'] === true) return 'sun'
  return fields['shade'] === true ? 'shade' : null
}

/**
 * The change and Turnstile token in a request body, or why it is invalid.
 * The owner's changes (`owner`) carry no token: they are parsed as a
 * visitor's, with a stand-in.
 */
export function parseChange(body: unknown, owner = false): Parsed<Change> {
  if (!isRecord(body)) return fail('body')
  const { venueId } = body
  if (typeof venueId !== 'string') return fail('venueId')
  const token = owner ? 'owner' : body['token']
  if (!isToken(token)) return fail('token')
  const broken = FLAG_RULES.find(([, isBroken]) => isBroken(body))
  if (broken) return fail(broken[0])
  const change = changeParts(body, venueId, token)
  return typeof change === 'string'
    ? fail(change)
    : { ok: true, value: change, token }
}

/** The change's parts, or why one is invalid (or there are none). */
function changeParts(
  body: Fields,
  venueId: string,
  token: string,
): Change | string {
  const price = pricePart(body['price'], venueId, token)
  if (typeof price === 'string') return price
  const reports = reportParts(body, venueId, token)
  if (typeof reports === 'string') return reports
  const sky = skyOf(body)
  if (!price && reports.length === 0 && sky === null) return 'empty'
  // parseSuggestion and parseReport have checked venueId when either ran.
  return VENUE_ID.test(venueId) ? { venueId, price, reports, sky } : 'venueId'
}
