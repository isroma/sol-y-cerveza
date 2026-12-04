import { describe, expect, it } from 'vitest'
import { hintPin } from './hintPin.ts'

const W = 400
const H = 600

describe('hintPin', () => {
  it('picks the sunny badge nearest the centre', () => {
    const id = hintPin(
      [
        { id: 'shade', x: 200, y: 300, sunny: false },
        { id: 'far', x: 80, y: 150, sunny: true },
        { id: 'near', x: 230, y: 330, sunny: true },
      ],
      W,
      H,
      null,
    )
    expect(id).toBe('near')
  })

  it('falls back to any badge when none is sunny', () => {
    expect(
      hintPin([{ id: 'a', x: 200, y: 300, sunny: false }], W, H, null),
    ).toBe('a')
  })

  it('stays on its badge while that one is in view', () => {
    const candidates = [
      { id: 'kept', x: 100, y: 200, sunny: false },
      { id: 'better', x: 200, y: 300, sunny: true },
    ]
    expect(hintPin(candidates, W, H, 'kept')).toBe('kept')
  })

  it('ignores badges at the edges, and gives null with none in view', () => {
    expect(
      hintPin([{ id: 'edge', x: 10, y: 300, sunny: true }], W, H, null),
    ).toBe(null)
    expect(hintPin([], W, H, null)).toBe(null)
  })
})
