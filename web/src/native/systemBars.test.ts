import { afterEach, describe, expect, it, vi } from 'vitest'

const setStyle = vi.fn(() => Promise.resolve())
vi.mock('@capacitor/core', () => ({
  SystemBars: { setStyle },
  SystemBarsStyle: { Dark: 'DARK', Light: 'LIGHT', Default: 'DEFAULT' },
}))

const { isNativeApp, setSystemBarsForTheme } = await import('./systemBars.ts')

/** A minimal DOM in which the status bar inset reads `top` pixels. */
function stubApp({ native, top }: { native: boolean; top: number }): void {
  vi.stubGlobal('window', {
    Capacitor: { isNativePlatform: () => native },
  })
  vi.stubGlobal('document', {
    createElement: () => ({ style: {}, remove: () => {} }),
    body: { append: () => {} },
  })
  vi.stubGlobal('getComputedStyle', () => ({ paddingTop: `${top}px` }))
}

describe('setSystemBarsForTheme', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    setStyle.mockClear()
  })

  it('does nothing on the website', async () => {
    stubApp({ native: false, top: 0 })
    expect(isNativeApp()).toBe(false)
    await setSystemBarsForTheme(true)
    expect(setStyle).not.toHaveBeenCalled()
  })

  it('follows the theme when the page is drawn under the status bar', async () => {
    stubApp({ native: true, top: 54 })
    await setSystemBarsForTheme(true)
    expect(setStyle).toHaveBeenLastCalledWith({ style: 'DARK' })
    await setSystemBarsForTheme(false)
    expect(setStyle).toHaveBeenLastCalledWith({ style: 'LIGHT' })
  })

  it('follows the device when the WebView is padded below the bar', async () => {
    stubApp({ native: true, top: 0 })
    await setSystemBarsForTheme(true)
    expect(setStyle).toHaveBeenLastCalledWith({ style: 'DEFAULT' })
  })
})
