import { describe, expect, it } from 'vitest'
import { isFirstVisit, markTourSeen } from './firstVisit.ts'

const memory = () => {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

describe('first visit', () => {
  it('is true until the tour has been seen', () => {
    const storage = memory()
    expect(isFirstVisit(storage)).toBe(true)
    markTourSeen(storage)
    expect(isFirstVisit(storage)).toBe(false)
  })

  it('is false where storage is missing or throws', () => {
    expect(isFirstVisit(null)).toBe(false)
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(isFirstVisit(broken)).toBe(false)
    expect(() => markTourSeen(broken)).not.toThrow()
  })
})
