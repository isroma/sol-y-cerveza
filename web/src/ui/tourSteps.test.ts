import { describe, expect, it } from 'vitest'
import { pickBadge, placeCard } from './tourSteps.ts'

const AREA = { left: 0, top: 0, right: 400, bottom: 600 }

describe('pickBadge', () => {
  it('picks the sunny badge nearest the centre', () => {
    const i = pickBadge(
      [
        { x: 200, y: 300, sunny: false },
        { x: 80, y: 150, sunny: true },
        { x: 230, y: 330, sunny: true },
      ],
      AREA,
    )
    expect(i).toBe(2)
  })

  it('falls back to any badge, and to -1 with none inside', () => {
    expect(pickBadge([{ x: 200, y: 300, sunny: false }], AREA)).toBe(0)
    expect(pickBadge([{ x: 10, y: 300, sunny: true }], AREA)).toBe(-1)
    expect(pickBadge([], AREA)).toBe(-1)
  })
})

describe('placeCard', () => {
  const viewport = { width: 390, height: 844 }
  const card = { width: 300, height: 160 }
  const place = (target: Parameters<typeof placeCard>[0]['target']) =>
    placeCard({ target, viewport, card })

  it('goes under a target near the top', () => {
    expect(place({ left: 100, top: 100, right: 140, bottom: 140 })).toEqual({
      left: 16,
      top: 154,
    })
  })

  it('goes above a target near the bottom', () => {
    expect(place({ left: 0, top: 740, right: 390, bottom: 830 })).toEqual({
      left: 45,
      top: 566,
    })
  })

  it('stays on screen above a tall target', () => {
    expect(place({ left: 0, top: 100, right: 390, bottom: 830 })).toEqual({
      left: 45,
      top: 16,
    })
  })

  it('is centred with no target', () => {
    expect(place(null)).toEqual({ left: 45, top: 342 })
  })
})
