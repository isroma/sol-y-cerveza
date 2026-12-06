/** Small shared checks for request bodies. */

/** A parsed request body with its Turnstile token, or why it is invalid. */
export type Parsed<T> =
  { ok: true; value: T; token: string } | { ok: false; error: string }

export const fail = (error: string): { ok: false; error: string } => ({
  ok: false,
  error,
})

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** A Turnstile token (or the owner's stand-in): 1 to 4096 characters. */
export const isToken = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 4096

export const isIntIn = (
  value: unknown,
  min: number,
  max: number,
): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max

/** -1, 0 or 1, for sorting strings (ISO timestamps) without a locale. */
export const compareText = (a: string, b: string): number =>
  Number(a > b) - Number(a < b)
