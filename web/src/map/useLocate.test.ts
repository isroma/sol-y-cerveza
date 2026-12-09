import { describe, expect, it, vi } from 'vitest'

vi.mock('maplibre-gl', () => ({ Marker: class {} }))
const { opensOnUser } = await import('./useLocate.ts')

describe('opensOnUser', () => {
  it('opens on the visitor when location is allowed', () => {
    expect(opensOnUser('granted', false)).toBe(true)
    expect(opensOnUser('granted', true)).toBe(true)
  })

  it('where the browser cannot tell (iOS), only after an earlier fix', () => {
    expect(opensOnUser('unknown', true)).toBe(true)
    expect(opensOnUser('unknown', false)).toBe(false)
  })

  it('never when location is refused', () => {
    expect(opensOnUser('denied', true)).toBe(false)
    expect(opensOnUser('denied', false)).toBe(false)
  })
})
