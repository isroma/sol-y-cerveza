import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetched, getJson, postDecision, sendJson } from './adminFetch.ts'

afterEach(() => vi.unstubAllGlobals())

const answer = (body: unknown, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(body, { status })),
  )

describe('getJson', () => {
  it('returns the body, or throws with the endpoint’s error or the status', async () => {
    answer({ a: 1 })
    expect(await getJson('/x')).toEqual({ a: 1 })
    answer({ error: 'not configured' }, 503)
    await expect(getJson('/x')).rejects.toThrow('not configured')
    vi.stubGlobal('fetch', async () => new Response('down', { status: 502 }))
    await expect(getJson('/x')).rejects.toThrow('GET /x: HTTP 502')
  })
})

describe('fetched', () => {
  it('never rejects: the parsed data or why it failed', async () => {
    answer({ a: 1 })
    expect(await fetched('/x', (b) => b)).toEqual({
      data: { a: 1 },
      error: null,
    })
    answer({ error: 'nope' }, 500)
    expect(await fetched('/x', (b) => b)).toEqual({ data: null, error: 'nope' })
  })
})

describe('sendJson and postDecision', () => {
  it('sends JSON and reports failures their own way', async () => {
    const fetchMock = vi.fn(
      async () => new Response('bad row', { status: 400 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    await expect(sendJson('/x', 'PUT', { a: 1 })).rejects.toThrow('bad row')
    expect(fetchMock).toHaveBeenCalledWith('/x', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{"a":1}',
    })
    expect(await postDecision('/x', {})).toBe('HTTP 400')
    answer({ ok: true })
    expect(await postDecision('/x', {})).toBeNull()
  })
})
