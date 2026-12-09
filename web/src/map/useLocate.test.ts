import { describe, expect, it, vi } from 'vitest'

vi.mock('maplibre-gl', () => ({ Marker: class {} }))
const { opensOnUser } = await import('./useLocate.ts')

describe('opensOnUser', () => {
  it('opens on the visitor when location is allowed', () => {
    expect(opensOnUser('granted', 'new')).toBe(true)
    expect(opensOnUser('granted', 'refused')).toBe(true)
  })

  it('asks on a first visit, and where the browser cannot tell (iOS)', () => {
    expect(opensOnUser('unknown', 'new')).toBe(true)
    expect(opensOnUser('unknown', 'located')).toBe(true)
  })

  it('does not ask again after a refusal', () => {
    expect(opensOnUser('unknown', 'refused')).toBe(false)
    expect(opensOnUser('denied', 'new')).toBe(false)
    expect(opensOnUser('denied', 'located')).toBe(false)
  })
})
