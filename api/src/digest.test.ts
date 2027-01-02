import { afterEach, describe, expect, it, vi } from 'vitest'
import { digestText, sendDigest } from './digest.ts'
import type { Env } from './env.ts'

describe('digestText', () => {
  it('says nothing when nothing is new', () => {
    expect(digestText({ prices: 0, reports: 0, sun: 0 })).toBeNull()
  })

  it('lists only what is new, singular and plural', () => {
    expect(digestText({ prices: 3, reports: 1, sun: 0 })).toBe(
      'New to review: 3 prices, 1 venue report',
    )
    expect(digestText({ prices: 0, reports: 0, sun: 2 })).toBe(
      'New to review: 2 sun or shade reports',
    )
  })
})

describe('sendDigest', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  /** One pending price, and how many times a push was recorded. */
  function setup(answer: () => Promise<Response>) {
    const fetched = vi.fn(answer)
    vi.stubGlobal('fetch', fetched)
    const recorded = vi.fn(() => Promise.resolve())
    const statement = {
      bind: () => statement,
      first: () => Promise.resolve({ prices: 1, reports: 0, sun: 0 }),
      run: recorded,
    }
    const env = {
      NTFY_TOPIC: 'secret-topic',
      DB: { prepare: () => statement },
    } as unknown as Env
    return { env, fetched, recorded }
  }
  const status = (code: number) => new Response(null, { status: code })

  it('retries a refused or failed push, and records it once it is sent', async () => {
    const answers = [
      () => Promise.resolve(status(429)),
      () => Promise.reject(new Error('down')),
    ]
    const { env, fetched, recorded } = setup(() =>
      (answers.shift() ?? (() => Promise.resolve(status(200))))(),
    )
    await sendDigest(env, 0)
    expect(fetched).toHaveBeenCalledTimes(3)
    expect(recorded).toHaveBeenCalledTimes(1)
  })

  it('gives up without recording the push or naming the topic', async () => {
    const { env, fetched, recorded } = setup(() => Promise.resolve(status(429)))
    await expect(sendDigest(env, 0)).rejects.toThrow(
      /^ntfy answered 429 \(10 tries\)$/,
    )
    expect(fetched).toHaveBeenCalledTimes(10)
    expect(recorded).not.toHaveBeenCalled()
  })
})
