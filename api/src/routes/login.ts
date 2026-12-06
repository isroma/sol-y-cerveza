import type { Env } from '../env.ts'
import { identity, ipSalt } from '../guard.ts'
import { clientIp, json, jsonBody } from '../http.ts'
import {
  LOGIN_HOURLY_LIMIT,
  LOGIN_NETWORK_LIMIT,
  LOGIN_WINDOW_MINUTES,
  safeEqual,
} from '../logic.ts'
import { isRecord } from '../parse.ts'

/**
 * Logs one login attempt from `netHash`, unless the network or everyone is
 * over the limit (then false). One statement, so parallel guesses can't slip
 * past; attempts older than a day are pruned.
 */
async function takeAttempt(env: Env, netHash: string): Promise<boolean> {
  const now = Date.now()
  const iso = (ms: number) => new Date(ms).toISOString()
  const [taken] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO login_attempts (net_hash, at)
       SELECT ?1, ?2
       WHERE (SELECT COUNT(*) FROM login_attempts WHERE net_hash = ?1 AND at >= ?3) < ?4
         AND (SELECT COUNT(*) FROM login_attempts WHERE at >= ?5) < ?6`,
    ).bind(
      netHash,
      iso(now),
      iso(now - LOGIN_WINDOW_MINUTES * 60_000),
      LOGIN_NETWORK_LIMIT,
      iso(now - 3600_000),
      LOGIN_HOURLY_LIMIT,
    ),
    env.DB.prepare('DELETE FROM login_attempts WHERE at < ?').bind(
      iso(now - 86400_000),
    ),
  ])
  return Boolean(taken?.meta.changes)
}

function parseCredentials(
  body: unknown,
): { username: string; password: string } | null {
  if (!isRecord(body)) return null
  const { username, password } = body
  return typeof username === 'string' && typeof password === 'string'
    ? { username, password }
    : null
}

/**
 * POST /v1/login: the owner's username and password (secrets OWNER_USERNAME
 * and OWNER_PASSWORD) for the owner token, which the app keeps in the
 * browser. Each attempt takes a slot first, in one statement, so parallel
 * guesses can't slip past the limits; a good login gives its network's slots
 * back. Answers 401 the same way for a wrong username or password.
 */
export async function login(request: Request, env: Env): Promise<Response> {
  const salt = ipSalt(env)
  if (typeof salt !== 'string') return salt
  const {
    OWNER_USERNAME: user,
    OWNER_PASSWORD: secret,
    OWNER_TOKEN: token,
  } = env
  if (!user || !secret || !token) return json({ error: 'not configured' }, 503)
  const read = await jsonBody(request)
  if (read instanceof Response) return read
  const credentials = parseCredentials(read.body)
  if (!credentials) return json({ error: 'invalid body' }, 400)
  const { username, password } = credentials

  const { netHash } = await identity(salt, clientIp(request))
  const taken = await takeAttempt(env, netHash)
  if (!taken)
    return json({ error: 'too many attempts' }, 429, {
      'Retry-After': String(LOGIN_WINDOW_MINUTES * 60),
    })

  // Both compared every time, so the answer doesn't tell which was wrong.
  const userOk = safeEqual(username, user)
  const passwordOk = safeEqual(password, secret)
  if (!(userOk && passwordOk)) return json({ error: 'wrong login' }, 401)
  await env.DB.prepare('DELETE FROM login_attempts WHERE net_hash = ?')
    .bind(netHash)
    .run()
  return json({ token }, 200)
}
