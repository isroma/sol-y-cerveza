import type { ExpressionSpecification } from 'maplibre-gl'
import { describe, expect, it } from 'vitest'
import {
  DECKS_ZOOM,
  bridgeOpacity,
  bridgeRoadFilter,
  isBridgeRoadLayer,
  parseBridges,
} from './bridgeMesh.ts'
import { RELIEF_ZOOM } from './camera.ts'

const decks: [number, number][][][] = [
  [
    [
      [-6.99, 38.87],
      [-6.98, 38.87],
      [-6.98, 38.88],
      [-6.99, 38.87],
    ],
  ],
]

describe('bridges', () => {
  it('parses the file and rejects an older or malformed one', () => {
    const bridge = {
      kind: 'palmas',
      origin: [-6.99, 38.87],
      along: [1, 0],
      length: 500,
      width: 7,
      height: 12,
      ramps: [90, 90],
      extend: [18, 18],
      streets: [{ class: 'path', line: [[0, 0.5]] }],
    }
    expect(parseBridges({ v: 2, bridges: [bridge], decks }).bridges).toEqual([
      bridge,
    ])
    expect(() =>
      parseBridges({ v: 1, origin: [0, 0], triangles: [], decks }),
    ).toThrow()
    expect(() =>
      parseBridges({ v: 2, bridges: [{ ...bridge, kind: 'other' }], decks }),
    ).toThrow()
  })

  it('fades in with the 3D buildings', () => {
    expect(bridgeOpacity(RELIEF_ZOOM)).toBe(0)
    expect(bridgeOpacity(RELIEF_ZOOM + 0.15)).toBeCloseTo(0.5)
    expect(bridgeOpacity(RELIEF_ZOOM + 1)).toBe(1)
  })

  it('hands the bridge roads to the decks only from DECKS_ZOOM', () => {
    expect(DECKS_ZOOM).toBeGreaterThan(RELIEF_ZOOM)
    const own: ExpressionSpecification = ['==', ['get', 'brunnel'], 'bridge']
    expect(bridgeRoadFilter('bridge_street', own, decks)).toEqual([
      'all',
      own,
      ['!', ['within', { type: 'MultiPolygon', coordinates: decks }]],
    ])
    expect(bridgeRoadFilter('road_area_pattern', null, decks)).toEqual([
      '!=',
      ['get', 'class'],
      'bridge',
    ])
    // A legacy filter is left as it is.
    expect(
      bridgeRoadFilter('bridge_street', ['==', 'class', 'minor'], decks),
    ).toEqual(['==', 'class', 'minor'])
  })

  it('touches only the bridge roads and the bridge areas', () => {
    expect(isBridgeRoadLayer('bridge_trunk_primary', 'line')).toBe(true)
    expect(isBridgeRoadLayer('road_area_pattern', 'fill')).toBe(true)
    expect(isBridgeRoadLayer('road_trunk_primary', 'line')).toBe(false)
    expect(isBridgeRoadLayer('bridge_label', 'symbol')).toBe(false)
  })
})
