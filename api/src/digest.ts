/**
 * The owner's daily digest (#673): one push through ntfy.sh saying how many visitor
 * prices and reports wait in the admin's queues, only when there are any. Counts
 * only: no venue and nothing a visitor wrote leaves the Worker.
 */
import type { Env } from './env.ts'
import { NOT_REJECTED } from './routes/prices.ts'

type Pending = { prices: number; reports: number; sun: number }

/**
 * Prices are counted as the queue groups them. The owner's own reports are left
 * out: the admin applies them without review.
 */
const PENDING = `SELECT
  (SELECT COUNT(*) FROM (
    SELECT 1 FROM suggestions s WHERE status = 'pending' AND ${NOT_REJECTED}
    GROUP BY venue_id, item, brand, cents)) AS prices,
  (SELECT COUNT(*) FROM venue_reports WHERE status = 'pending' AND by_owner = 0) AS reports,
  (SELECT COUNT(*) FROM sun_reports WHERE status = 'pending' AND by_owner = 0) AS sun`

const counted = (n: number, noun: string) =>
  n === 0 ? [] : [`${n} ${noun}${n === 1 ? '' : 's'}`]

/** The push's text, or null when nothing is pending. */
export function digestText({ prices, reports, sun }: Pending): string | null {
  const parts = [
    ...counted(prices, 'price'),
    ...counted(reports, 'venue report'),
    ...counted(sun, 'sun or shade report'),
  ]
  return parts.length === 0 ? null : `To review: ${parts.join(', ')}`
}

/** Sends the digest; without NTFY_TOPIC it does nothing. Throws when ntfy refuses it. */
export async function sendDigest(env: Env): Promise<void> {
  if (!env.NTFY_TOPIC) return
  const pending = await env.DB.prepare(PENDING).first<Pending>()
  const text = pending && digestText(pending)
  if (!text) return
  const response = await fetch(
    `https://ntfy.sh/${encodeURIComponent(env.NTFY_TOPIC)}`,
    {
      method: 'POST',
      headers: { Title: 'Sol y Cerveza' },
      body: text,
      signal: AbortSignal.timeout(10_000),
    },
  )
  // The topic is a secret: never put it, or the URL, in the error.
  if (!response.ok) throw new Error(`ntfy answered ${response.status}`)
}
