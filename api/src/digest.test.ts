import { describe, expect, it } from 'vitest'
import { digestText } from './digest.ts'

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
