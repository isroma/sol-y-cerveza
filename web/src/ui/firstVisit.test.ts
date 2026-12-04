import { describe, expect, it } from 'vitest'
import { afterTime, isFirstVisit, markHintsSeen } from './firstVisit.ts'

const memory = () => {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

describe('first-visit hints', () => {
  it('shows on a first visit only', () => {
    const storage = memory()
    expect(isFirstVisit(storage)).toBe(true)
    markHintsSeen(storage)
    expect(isFirstVisit(storage)).toBe(false)
  })

  it('shows nothing where storage is missing or throws', () => {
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
    expect(() => markHintsSeen(broken)).not.toThrow()
  })

  it('moves from the time bar to the badges', () => {
    expect(afterTime('time')).toBe('tap')
    expect(afterTime('tap')).toBe('tap')
    expect(afterTime(null)).toBe(null)
  })
})
