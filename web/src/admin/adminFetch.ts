import { z } from 'zod'

/**
 * The admin page's calls to its dev-server endpoints (`endpoints.ts`), in one
 * place: GET JSON, send JSON, POST a decision. Dev only.
 */

const apiError = z.object({ error: z.string() })

/**
 * GETs JSON from an admin endpoint. Throws with the endpoint's own `error`
 * when it sends one, else with the URL and the HTTP status.
 */
export async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url)
  if (response.ok) return await response.json()
  const body: unknown = await response.json().catch(() => null)
  const parsed = apiError.safeParse(body)
  throw new Error(
    parsed.success ? parsed.data.error : `GET ${url}: HTTP ${response.status}`,
  )
}

/** A GET's result: the data, or why it failed. */
export type Fetched<T> = { data: T | null; error: string | null }

/** `getJson` then `parse`, as a result that never rejects. */
export async function fetched<T>(
  url: string,
  parse: (body: unknown) => T,
): Promise<Fetched<T>> {
  try {
    return { data: parse(await getJson(url)), error: null }
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e) }
  }
}

/** Sends `body` as JSON (none for a DELETE) with `method`; throws with the answer's text when it fails. */
export async function sendJson(
  url: string,
  method: 'PUT' | 'POST' | 'DELETE',
  body?: unknown,
): Promise<Response> {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!response.ok) throw new Error(await response.text())
  return response
}

/** POSTs a decision to an admin endpoint; null, or why it failed. Never rejects. */
export async function postDecision(
  url: string,
  body: unknown,
): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return response.ok ? null : `HTTP ${response.status}`
  } catch (e) {
    return String(e)
  }
}
