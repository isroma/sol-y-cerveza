import { afterEach, describe, expect, it, vi } from 'vitest'

type PluginCallback = (
  position: { coords: { longitude: number; latitude: number } } | null,
  error?: unknown,
) => void
let pluginCallback: PluginCallback = () => {}
const clearWatch = vi.fn(() => Promise.resolve())
vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    watchPosition: (_options: unknown, callback: PluginCallback) => {
      pluginCallback = callback
      return Promise.resolve('watch-1')
    },
    clearWatch,
    checkPermissions: () => Promise.resolve(nativePermissions),
  },
}))
let nativePermissions = { location: 'prompt', coarseLocation: 'prompt' }

const { canLocate, locationGranted, watchLocation } =
  await import('./location.ts')

const handlers = () => ({ onFix: vi.fn(), onError: vi.fn() })
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('watchLocation on the website', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('follows navigator.geolocation and stops it', () => {
    const clear = vi.fn()
    let success: (p: {
      coords: { longitude: number; latitude: number }
    }) => void = () => {}
    let failure: (e: {
      code: number
      PERMISSION_DENIED: number
    }) => void = () => {}
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', {
      geolocation: {
        watchPosition: (ok: typeof success, ko: typeof failure) => {
          success = ok
          failure = ko
          return 7
        },
        clearWatch: clear,
      },
    })
    expect(canLocate()).toBe(true)
    const h = handlers()
    const stop = watchLocation(h)
    success({ coords: { longitude: -6.97, latitude: 38.88 } })
    expect(h.onFix).toHaveBeenCalledWith([-6.97, 38.88])
    failure({ code: 1, PERMISSION_DENIED: 1 })
    expect(h.onError).toHaveBeenCalledWith(true)
    stop()
    expect(clear).toHaveBeenCalledWith(7)
  })

  it('cannot locate without the API', () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', {})
    expect(canLocate()).toBe(false)
  })
})

describe('watchLocation in the apps', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    clearWatch.mockClear()
  })

  it('uses the native plugin, reports a refusal, and clears the watch', async () => {
    vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true } })
    vi.stubGlobal('navigator', {})
    expect(canLocate()).toBe(true)
    const h = handlers()
    const stop = watchLocation(h)
    await flush()
    pluginCallback({ coords: { longitude: -6.97, latitude: 38.88 } })
    expect(h.onFix).toHaveBeenCalledWith([-6.97, 38.88])
    pluginCallback(null, new Error('Location permission was denied'))
    expect(h.onError).toHaveBeenLastCalledWith(true)
    pluginCallback(null, new Error('Location unavailable'))
    expect(h.onError).toHaveBeenLastCalledWith(false)
    stop()
    expect(clearWatch).toHaveBeenCalledWith({ id: 'watch-1' })
  })

  it('clears a watch that starts after it was stopped', async () => {
    vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true } })
    const stop = watchLocation(handlers())
    stop()
    await flush()
    expect(clearWatch).toHaveBeenCalledWith({ id: 'watch-1' })
  })
})

describe('locationGranted', () => {
  afterEach(() => vi.unstubAllGlobals())

  const website = (state: string | null) => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', {
      geolocation: {},
      ...(state === null
        ? {}
        : { permissions: { query: () => Promise.resolve({ state }) } }),
    })
  }

  it('on the website, is true only once the visitor allowed it', async () => {
    website('granted')
    expect(await locationGranted()).toBe(true)
    website('prompt')
    expect(await locationGranted()).toBe(false)
    website('denied')
    expect(await locationGranted()).toBe(false)
  })

  it('is false without the Permissions API, never asking', async () => {
    website(null)
    expect(await locationGranted()).toBe(false)
  })

  it('is false when the query fails', async () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', {
      geolocation: {},
      permissions: { query: () => Promise.reject(new TypeError('name')) },
    })
    expect(await locationGranted()).toBe(false)
  })

  it('in the apps, reads the plugin: precise or approximate', async () => {
    vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true } })
    nativePermissions = { location: 'prompt', coarseLocation: 'prompt' }
    expect(await locationGranted()).toBe(false)
    nativePermissions = { location: 'denied', coarseLocation: 'granted' }
    expect(await locationGranted()).toBe(true)
    nativePermissions = { location: 'granted', coarseLocation: 'granted' }
    expect(await locationGranted()).toBe(true)
  })
})
