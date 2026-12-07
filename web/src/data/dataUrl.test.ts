import { describe, expect, it } from 'vitest'
import { dataUrl, LIVE_DATA_BASE } from './dataUrl.ts'

describe('dataUrl', () => {
  it('loads from the site itself on the web', () => {
    expect(dataUrl('trees.json', false)).toBe('./data/trees.json')
  })

  it('loads from the live site in the apps', () => {
    expect(dataUrl('trees.json', true)).toBe(`${LIVE_DATA_BASE}trees.json`)
    expect(LIVE_DATA_BASE).toBe('https://isroma.github.io/sol-y-cerveza/data/')
  })
})

describe('dataUrl without an explicit platform', () => {
  it('follows the Capacitor runtime on the global object', () => {
    expect(dataUrl('terraces.json')).toBe('./data/terraces.json')
    Reflect.set(globalThis, 'Capacitor', { isNativePlatform: () => true })
    try {
      expect(dataUrl('terraces.json')).toBe(`${LIVE_DATA_BASE}terraces.json`)
    } finally {
      Reflect.deleteProperty(globalThis, 'Capacitor')
    }
  })
})
