import { describe, expect, it } from 'vitest'
import { STEP_MINUTES, type SunState } from '../sun/sunState.ts'
import { hourStates } from './sunHours.ts'

const STEPS = (24 * 60) / STEP_MINUTES
const day = (fill: (minute: number) => SunState): SunState[] =>
  Array.from({ length: STEPS }, (_, i) => fill(i * STEP_MINUTES))

describe('hourStates', () => {
  it('colours each two-hour block by its sun', () => {
    const timeline = day((m) =>
      m < 9 * 60 || m >= 18 * 60
        ? 'night'
        : m >= 12 * 60 && m < 14 * 60 + 30
          ? 'sun'
          : 'shade',
    )
    const states = hourStates(timeline, null)
    expect(states).toEqual([
      'shade', // 08–10, half night
      'shade', // 10–12
      'sun', // 12–14
      'part', // 14–16, sun a quarter of it
      'shade', // 16–18
      'night', // 18–20
      'night', // 20–22
    ])
  })

  it('marks blocks whose sun is mostly visitors', () => {
    const timeline = day((m) => (m >= 12 * 60 && m < 13 * 60 ? 'sun' : 'shade'))
    const approximate = timeline.map((_, i) => i * STEP_MINUTES >= 12 * 60)
    expect(hourStates(timeline, approximate)[2]).toBe('visitors')
  })
})
