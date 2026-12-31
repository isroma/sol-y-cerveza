import { describe, expect, it } from 'vitest'
import {
  buildBridge,
  DECK_FLOATS,
  deckAlpha,
  deckHeight,
  SOLID_FLOATS,
  streetOffset,
} from './bridgeGeometry.ts'
import type { Bridge } from './bridgeMesh.ts'
import { prismFrame } from './prismGeometry.ts'

const bridge: Bridge = {
  kind: 'palmas',
  origin: [-6.97, 38.88],
  along: [1, 0],
  length: 500,
  width: 20,
  height: 12,
  ramps: [90, 90],
  extend: [18, 10],
  streets: [
    {
      class: 'secondary',
      line: [
        [0, -4],
        [500, -5],
      ],
    },
    { class: 'path', line: [[0, 8]] },
  ],
}
const real: Bridge = {
  ...bridge,
  kind: 'real',
  pylon: { at: 300, height: 70 },
}
const frame = prismFrame(-6.97, 38.88)

/** The column at `offset` of an interleaved array. */
const column = (data: Float32Array, floats: number, offset: number) =>
  [...data].filter((_, i) => i % floats === offset)

describe('the deck', () => {
  it('runs flat over the river and eases down past both ends', () => {
    expect(deckHeight(bridge, 250)).toBe(12)
    expect(deckHeight(bridge, -18)).toBe(0)
    expect(deckHeight(bridge, 510)).toBe(0)
    expect(deckHeight(bridge, 27)).toBeCloseTo(6)
  })

  it('melts into the street at both ends', () => {
    expect(deckAlpha(bridge, -18)).toBe(0)
    expect(deckAlpha(bridge, 510)).toBe(0)
    expect(deckAlpha(bridge, 0)).toBe(1)
    expect(deckAlpha(bridge, 500)).toBe(1)
  })
})

describe('streetOffset', () => {
  it('follows the street, and holds its last offset past its ends', () => {
    const line = [
      [0, -4],
      [100, -6],
    ] as const
    expect(streetOffset(line, 50)).toBe(-5)
    expect(streetOffset(line, -20)).toBe(-4)
    expect(streetOffset(line, 180)).toBe(-6)
  })
})

describe('buildBridge', () => {
  it.each<Bridge>([
    bridge,
    { ...bridge, kind: 'universidad' },
    { ...bridge, kind: 'autonomia' },
    real,
  ])('models $kind above the ground, in whole triangles', (each) => {
    const { solid, deck, shadow } = buildBridge(each, frame)
    for (const [data, floats] of [
      [solid, SOLID_FLOATS],
      [deck, DECK_FLOATS],
      [shadow, 3],
    ] as const) {
      expect(data.length).toBeGreaterThan(0)
      expect(data.length % (floats * 3)).toBe(0)
      expect(data.every(Number.isFinite)).toBe(true)
      const heights = column(data, floats, 2)
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(-0.01)
      expect(Math.max(...heights)).toBeLessThan(each.pylon ? 70.5 : 13.1)
    }
    const lengths = column(solid, SOLID_FLOATS, 3).map((x, i) =>
      Math.hypot(
        x,
        solid[i * SOLID_FLOATS + 4] ?? 0,
        solid[i * SOLID_FLOATS + 5] ?? 0,
      ),
    )
    expect(Math.min(...lengths)).toBeCloseTo(1, 3)
    expect(Math.max(...lengths)).toBeCloseTo(1, 3)
  })

  it('gives each deck corner its distance to the streets', () => {
    const { deck } = buildBridge(bridge, frame)
    const last = deck.slice(-DECK_FLOATS)
    // The far end's left edge: past the last parapet, 9.55 m from the centre.
    expect(last[4]).toBeCloseTo(510)
    expect(last[5]).toBeCloseTo(-9.55 + 5)
    expect(last[6]).toBe(1000)
    expect(last[7]).toBeCloseTo(-9.55 - 8)
  })

  it('raises the pylon to its height, and casts no shadow from the fading ends', () => {
    const { solid, shadow } = buildBridge(real, frame)
    expect(Math.max(...column(solid, SOLID_FLOATS, 2))).toBeCloseTo(70)
    expect(Math.min(...column(shadow, 3, 0))).toBeGreaterThan(-10)
    expect(Math.min(...column(solid, SOLID_FLOATS, 0))).toBeCloseTo(-18)
  })
})
