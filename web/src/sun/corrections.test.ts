import { describe, expect, it } from 'vitest'
import {
  correctHorizon,
  crownSpans,
  correctionsByVenue,
  OBSTACLE_MAX_REACH,
  OBSTACLE_MIN_GAP,
  obstacleSpans,
  parseSunCorrections,
  runBins,
} from './corrections.ts'
import { sunCorrection as correction } from '../test/fixtures.ts'

const flat = (tenths: number) => new Array<number>(360).fill(tenths)

describe('parseSunCorrections', () => {
  it('keeps the corrections it can read and drops the rest', () => {
    const good = correction({})
    expect(
      parseSunCorrections({
        corrections: [
          good,
          { ...good, from: 360 },
          { ...good, altitude: 24.3 },
          { venueId: 'x' },
        ],
      }),
    ).toEqual([good])
  })

  it('throws on an answer of the wrong shape', () => {
    expect(() => parseSunCorrections({ prices: [] })).toThrow()
  })
})

describe('runBins', () => {
  it('runs from one bin to another, both included', () => {
    expect(runBins(170, 173)).toEqual([170, 171, 172, 173])
    expect(runBins(5, 5)).toEqual([5])
  })

  it('wraps across north when from > to', () => {
    expect(runBins(358, 1)).toEqual([358, 359, 0, 1])
  })
})

describe('correctHorizon', () => {
  // Models close above the caps: none spans an obstacle (ADR-0018).
  it('caps the run at the lower of the model and the correction', () => {
    const horizon = flat(280)
    horizon[171] = 150
    const corrected = correctHorizon(
      horizon,
      [correction({ from: 170, to: 172, altitude: 200 })],
      false,
    )
    expect(corrected?.all.slice(169, 174)).toEqual([280, 200, 150, 200, 280])
    // Unconfirmed: the confirmed horizon is the model's.
    expect(corrected?.confirmed?.slice(169, 174)).toEqual([
      280, 280, 150, 280, 280,
    ])
  })

  it('wraps a run across north', () => {
    const corrected = correctHorizon(
      flat(280),
      [correction({ from: 359, to: 0, altitude: 200 })],
      false,
    )
    expect(corrected?.all[358]).toBe(280)
    expect(corrected?.all[359]).toBe(200)
    expect(corrected?.all[0]).toBe(200)
    expect(corrected?.all[1]).toBe(280)
  })

  it('counts a correction only in its own season', () => {
    const winter = [correction({ leafOff: true })]
    expect(correctHorizon(flat(300), winter, false)).toBeNull()
    expect(correctHorizon(flat(300), winter, true)).not.toBeNull()
  })

  it('has nothing approximate when every cap is confirmed', () => {
    const corrected = correctHorizon(
      flat(280),
      [correction({ confirmed: true })],
      false,
    )
    expect(corrected?.all[180]).toBe(200)
    expect(corrected?.confirmed).toBeNull()
  })

  it('takes the lower cap where a confirmed and a visitors run overlap', () => {
    const corrected = correctHorizon(
      flat(280),
      [
        correction({ confirmed: true, altitude: 250 }),
        correction({ confirmed: false, altitude: 200 }),
      ],
      false,
    )
    expect(corrected?.all[180]).toBe(200)
    expect(corrected?.confirmed?.[180]).toBe(250)
  })
})

describe('correctionsByVenue', () => {
  it('groups the corrections by venue', () => {
    const a = correction({ venueId: 'a' })
    const b = correction({ venueId: 'b' })
    const a2 = correction({ venueId: 'a', from: 10, to: 12 })
    const byVenue = correctionsByVenue([a, b, a2])
    expect(byVenue.get('a')).toEqual([a, a2])
    expect(byVenue.get('b')).toEqual([b])
  })
})

// Shade floors (#527, ADR-0014).
describe('shade floors', () => {
  it('reads the answer’s shade list as floors, and an answer without one', () => {
    const run = correction({})
    expect(parseSunCorrections({ corrections: [], shade: [run] })).toEqual([
      { ...run, floor: true },
    ])
    expect(parseSunCorrections({ corrections: [run] })).toEqual([run])
  })

  it('raises the horizon to the floor, never lowers it', () => {
    const floor = {
      leafOff: false,
      from: 10,
      to: 11,
      altitude: 300,
      confirmed: true,
      floor: true,
    }
    const result = correctHorizon(flat(200), [floor], false)
    expect(result?.all[10]).toBe(300)
    expect(result?.all[12]).toBe(200)
    expect(correctHorizon(flat(400), [floor], false)?.all[10]).toBe(400)
    expect(result?.confirmed).toBeNull()
  })

  it('lets a cap win where both apply', () => {
    const floor = {
      leafOff: false,
      from: 10,
      to: 10,
      altitude: 300,
      confirmed: true,
      floor: true,
    }
    const cap = {
      leafOff: false,
      from: 10,
      to: 10,
      altitude: 150,
      confirmed: true,
    }
    expect(correctHorizon(flat(200), [cap, floor], false)?.all[10]).toBe(150)
  })

  it('keeps an unconfirmed floor out of the confirmed horizon', () => {
    const floor = {
      leafOff: false,
      from: 10,
      to: 10,
      altitude: 300,
      confirmed: false,
      floor: true,
    }
    const result = correctHorizon(flat(200), [floor], false)
    expect(result?.all[10]).toBe(300)
    expect(result?.confirmed?.[10]).toBe(200)
  })
})

// A cap through a deciduous crown spans the crown (#535, ADR-0015).
describe('crown spans', () => {
  /** A 60° crown from 150 to 210 that leaf-off lowers to 15°, open sky elsewhere. */
  const leafOn = flat(0).map((v, bin) => (bin >= 150 && bin <= 210 ? 600 : v))
  const bare = leafOn.map((v) => (v === 600 ? 150 : v))
  const cap = {
    leafOff: false,
    from: 175,
    to: 185,
    altitude: 250,
    confirmed: false,
  }

  it('lowers the whole crown to the leaf-off horizon, approximately', () => {
    const result = correctHorizon(leafOn, [cap], false, bare)
    expect(result?.all[150]).toBe(150)
    expect(result?.all[210]).toBe(150)
    expect(result?.all[180]).toBe(150)
    expect(result?.all[149]).toBe(0)
    expect(result?.confirmed?.[150]).toBe(600)
  })

  it('stays in its slice without a crown, in leaf-off, or for a floor', () => {
    // A cap close to the model: no obstacle span either (ADR-0018).
    const near = { ...cap, altitude: 550 }
    const building = correctHorizon(leafOn, [near], false, leafOn)
    expect(building?.all[150]).toBe(600)
    expect(building?.all[180]).toBe(550)
    expect(
      correctHorizon(leafOn, [{ ...near, leafOff: true }], true, bare)
        ?.all[150],
    ).toBe(600)
    expect(correctHorizon(leafOn, [near], false, null)?.all[150]).toBe(600)
    const floor = { ...cap, altitude: 700, floor: true }
    expect(correctHorizon(leafOn, [floor], false, bare)?.all[150]).toBe(600)
  })

  it('does not reach a crown the cap does not contradict', () => {
    // A second crown from 230 to 240, apart from the first.
    const two = leafOn.map((v, bin) => (bin >= 230 && bin <= 240 ? 600 : v))
    const twoBare = two.map((v) => (v === 600 ? 150 : v))
    const result = correctHorizon(two, [cap], false, twoBare)
    expect(result?.all[230]).toBe(600)
    expect(crownSpans(two, twoBare, cap)).toHaveLength(61)
  })

  it('leaves the crown to the leaf-off horizon, not an obstacle span', () => {
    expect(obstacleSpans(leafOn, cap, (bin) => leafOn[bin] === 600)).toEqual([])
  })
})

// A cap far below the model clears the obstacle it contradicts (ADR-0018).
describe('obstacle spans', () => {
  /** A 60° block from 150 to 250, a gentle slope to 64° at 250, open sky elsewhere. */
  const block = flat(0).map((v, bin) =>
    bin >= 150 && bin <= 250 ? 600 + Math.max(0, bin - 210) : v,
  )
  const cap = {
    leafOff: true,
    from: 175,
    to: 185,
    altitude: 250,
    confirmed: false,
  }

  it('clears the rest of the obstacle, approximately', () => {
    const result = correctHorizon(block, [cap], true)
    expect(result?.all[150]).toBe(0)
    expect(result?.all[180]).toBe(0)
    expect(result?.all[230]).toBe(0)
    expect(result?.confirmed?.[180]).toBe(600)
    expect(result?.confirmed?.[230]).toBe(620)
  })

  it('keeps a confirmed cap confirmed', () => {
    const result = correctHorizon(block, [{ ...cap, confirmed: true }], true)
    expect(result?.all[150]).toBe(0)
    expect(result?.confirmed).toBeNull()
  })

  it('reaches at most OBSTACLE_MAX_REACH past the contradicted bins', () => {
    const result = correctHorizon(flat(600), [cap], true)
    expect(result?.all[185 + OBSTACLE_MAX_REACH]).toBe(0)
    expect(result?.all[186 + OBSTACLE_MAX_REACH]).toBe(600)
    expect(result?.all[175 - OBSTACLE_MAX_REACH]).toBe(0)
    expect(result?.all[174 - OBSTACLE_MAX_REACH]).toBe(600)
  })

  it('stops where another obstacle starts', () => {
    // A 70° tower from 200 on: a jump of 10°.
    const tower = block.map((v, bin) => (bin >= 200 && bin <= 250 ? 700 : v))
    const result = correctHorizon(tower, [cap], true)
    expect(result?.all[199]).toBe(0)
    expect(result?.all[200]).toBe(700)
  })

  it('stays in its slice when the cap is close to the model', () => {
    const near = { ...cap, altitude: 600 - OBSTACLE_MIN_GAP + 1 }
    const result = correctHorizon(block, [near], true)
    expect(result?.all[180]).toBe(near.altitude)
    expect(result?.all[150]).toBe(600)
  })

  it('does not clear a shade floor', () => {
    const floor = { ...cap, from: 160, to: 162, altitude: 650, floor: true }
    const result = correctHorizon(block, [cap, floor], true)
    expect(result?.all[161]).toBe(650)
    // The floor splits the obstacle: the span does not cross it.
    expect(result?.all[155]).toBe(600)
    expect(result?.all[170]).toBe(0)
  })
})
