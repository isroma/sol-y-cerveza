import { describe, expect, it } from 'vitest'
import { hexColor, lightFrom, streetHalves } from './bridgeLayer.ts'
import type { Bridge } from './bridgeMesh.ts'

const bridge: Bridge = {
  kind: 'universidad',
  origin: [-6.98, 38.88],
  along: [1, 0],
  length: 500,
  width: 20,
  height: 12,
  ramps: [90, 90],
  extend: [18, 18],
  streets: [{ class: 'trunk', line: [[0, 0]] }],
}

describe('streetHalves', () => {
  // At zoom 20, 512 px tiles: 0.0581 m a pixel in Badajoz.
  it("matches the basemap's widths: carriageway, casing, path", () => {
    const [fill, casing, path] = streetHalves(bridge, 20)
    expect(fill).toBeCloseTo((18 * 0.0581) / 2, 2)
    expect(casing).toBeCloseTo((22 * 0.0581) / 2, 2)
    expect(path).toBeCloseTo((10 * 0.0581) / 2, 2)
  })

  it('draws a secondary road narrower than a trunk road', () => {
    const secondary = streetHalves(
      { ...bridge, streets: [{ class: 'secondary', line: [[0, 0]] }] },
      17,
    )
    expect(secondary[0]).toBeLessThan(streetHalves(bridge, 17)[0])
  })
})

describe('lightFrom', () => {
  it('points at the sun, never flatter than 25°', () => {
    const noon = lightFrom({ altitude: 60, azimuth: 180 })
    expect(noon[1]).toBeCloseTo(0.5)
    expect(noon[2]).toBeCloseTo(Math.sin(Math.PI / 3))
    const low = lightFrom({ altitude: 3, azimuth: 270 })
    expect(low[0]).toBeLessThan(0)
    expect(low[2]).toBeCloseTo(Math.sin((25 * Math.PI) / 180))
  })
})

describe('hexColor', () => {
  it('reads #RRGGBB colours', () => {
    expect(hexColor('#FF8000')).toEqual([1, 128 / 255, 0])
  })
})
