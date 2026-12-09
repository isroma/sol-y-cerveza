import { describe, expect, it } from 'vitest'
import { locationHistory, rememberLocated } from './locatedBefore.ts'

function memoryStorage() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  }
}

describe('locationHistory', () => {
  it('is new, then remembers a fix or a refusal', () => {
    const storage = memoryStorage()
    expect(locationHistory(storage)).toBe('new')
    rememberLocated(storage, true)
    expect(locationHistory(storage)).toBe('located')
    rememberLocated(storage, false)
    expect(locationHistory(storage)).toBe('refused')
    rememberLocated(storage, true)
    expect(locationHistory(storage)).toBe('located')
  })

  it('counts storage that is off or throws as refused', () => {
    expect(locationHistory(null)).toBe('refused')
    const broken = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    expect(locationHistory(broken)).toBe('refused')
    expect(() => rememberLocated(broken, true)).not.toThrow()
  })
})
