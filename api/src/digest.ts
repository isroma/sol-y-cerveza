/**
 * The owner's daily digest (#673): one push through ntfy.sh saying how many visitor
 * prices and reports reached the admin's queues since the last push (#675), only when
 * there are any. Counts only: no venue and nothing a visitor wrote leaves the Worker.
 */
import type { Env } from './env.ts'
import { NOT_REJECTED } from './routes/prices.ts'

type Pending = { prices: number; reports: number; sun: number }

const NEW = 'created_at > (SELECT at FROM last) AND created_at <= ?1'

/**
 * What is pending and arrived after the last push and up to `?1`. Prices are
 * counted as the queue groups them, by their oldest pending vote, so another vote
 * for the same price is not news. The owner's own reports are left out: the admin
 * applies them without review.
 */
const PENDING = `WITH last AS (SELECT COALESCE((SELECT at FROM digest_sends), '') AS at)
SELECT
  (SELECT COUNT(*) FROM (
    SELECT 1 FROM suggestions s WHERE status = 'pending' AND ${NOT_REJECTED}
    GROUP BY venue_id, item, brand, cents
    HAVING MIN(created_at) > (SELECT at FROM last) AND MIN(created_at) <= ?1)) AS prices,
  (SELECT COUNT(*) FROM venue_reports WHERE status = 'pending' AND by_owner = 0 AND ${NEW}) AS reports,
  (SELECT COUNT(*) FROM sun_reports WHERE status = 'pending' AND by_owner = 0 AND ${NEW}) AS sun`

const counted = (n: number, noun: string) =>
  n === 0 ? [] : [`${n} ${noun}${n === 1 ? '' : 's'}`]

/** The push's text, or null when nothing is new. */
export function digestText({ prices, reports, sun }: Pending): string | null {
  const parts = [
    ...counted(prices, 'price'),
    ...counted(reports, 'venue report'),
    ...counted(sun, 'sun or shade report'),
  ]
  return parts.length === 0 ? null : `New to review: ${parts.join(', ')}`
}

/** Retry rate-limited pushes a bounded number of times. */
export async function postDigest(topic: string, text: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers: { Title: 'Sol y Cerveza' },
      body: text,
      signal: AbortSignal.timeout(10_000),
    })
    if (response.status !== 429 || attempt >= 2) return response
    await response.body?.cancel()
    await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 2000))
  }
}

/**
 * Sends the digest; without NTFY_TOPIC it does nothing. Throws when ntfy refuses
 * it, before the push is recorded, so the next one counts the same items again.
 */
export async function sendDigest(env: Env): Promise<void> {
  if (!env.NTFY_TOPIC) return
  const now = new Date().toISOString()
  const pending = await env.DB.prepare(PENDING).bind(now).first<Pending>()
  const text = pending && digestText(pending)
  if (!text) return
  const response = await postDigest(env.NTFY_TOPIC, text)
  // The topic is a secret: never put it, or the URL, in the error.
  if (!response.ok) throw new Error(`ntfy answered ${response.status}`)
  await env.DB.prepare(
    `INSERT INTO digest_sends (id, at) VALUES (1, ?)
     ON CONFLICT (id) DO UPDATE SET at = excluded.at`,
  )
    .bind(now)
    .run()
}
