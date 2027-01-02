import { afterEach, describe, expect, it, vi } from 'vitest'
import { digestText, postDigest } from './digest.ts'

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

describe('posting a digest', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('retries rate limits and stops after success', async () => {
    vi.useFakeTimers()
    const fetcher = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
    const result = postDigest('private topic', 'New to review')
    await vi.runAllTimersAsync()
    expect((await result).status).toBe(200)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://ntfy.sh/private%20topic')
  })

  it('bounds rate-limit retries and does not retry other errors', async () => {
    vi.useFakeTimers()
    const fetcher = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 429 }))
    const result = postDigest('topic', 'text')
    await vi.runAllTimersAsync()
    expect((await result).status).toBe(429)
    expect(fetcher).toHaveBeenCalledTimes(3)
    fetcher.mockResolvedValue(new Response(null, { status: 500 }))
    expect((await postDigest('topic', 'text')).status).toBe(500)
    expect(fetcher).toHaveBeenCalledTimes(4)
  })
})
