import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sampleFile } from '../test/fixtures.ts'
import { LIVE_DATA_BASE } from './dataUrl.ts'

// In the apps, TERRACES_URL is fixed when the module loads: import it after
// the Capacitor runtime is on the global object.
describe('loadTerraces in the apps', () => {
  beforeEach(() => {
    vi.resetModules()
    Reflect.set(globalThis, 'Capacitor', { isNativePlatform: () => true })
  })
  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'Capacitor')
    vi.unstubAllGlobals()
  })

  const ok = () =>
    Promise.resolve(new Response(JSON.stringify(sampleFile), { status: 200 }))

  it('loads the live site’s terraces', async () => {
    const fetch = vi.fn(ok)
    vi.stubGlobal('fetch', fetch)
    const { loadTerraces } = await import('./terraces.ts')
    await loadTerraces()
    expect(fetch).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledWith(`${LIVE_DATA_BASE}terraces.json`)
  })

  it('falls back to the copy built into the app when the live one fails', async () => {
    const fetch = vi.fn((url: string) =>
      url.startsWith('https://') ? Promise.reject(new Error('offline')) : ok(),
    )
    vi.stubGlobal('fetch', fetch)
    const { loadTerraces } = await import('./terraces.ts')
    const loaded = await loadTerraces()
    expect(loaded.file.terraces.length).toBeGreaterThan(0)
    expect(fetch).toHaveBeenLastCalledWith('./data/terraces.json')
  })
})
