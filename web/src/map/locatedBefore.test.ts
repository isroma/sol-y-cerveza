import { describe, expect, it } from 'vitest'
import { locatedBefore, rememberLocated } from './locatedBefore.ts'

function memoryStorage() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  }
}

describe('locatedBefore', () => {
  it('remembers a fix and forgets it on a refusal', () => {
    const storage = memoryStorage()
    expect(locatedBefore(storage)).toBe(false)
    rememberLocated(storage, true)
    expect(locatedBefore(storage)).toBe(true)
    rememberLocated(storage, false)
    expect(locatedBefore(storage)).toBe(false)
  })

  it('is false without storage, or when it throws', () => {
    expect(locatedBefore(null)).toBe(false)
    const broken = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {},
    }
    expect(locatedBefore(broken)).toBe(false)
    expect(() => rememberLocated(broken, true)).not.toThrow()
  })
})
