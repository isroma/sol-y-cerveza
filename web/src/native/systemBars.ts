/** True inside the iOS or Android app (Capacitor), false on the website. */
export function isNativeApp(): boolean {
  return window.Capacitor?.isNativePlatform?.() === true
}

/** The status bar's height as the page sees it (0 when the page isn't under it). */
function safeAreaTop(): number {
  const probe = document.createElement('div')
  probe.style.cssText =
    'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top)'
  document.body.append(probe)
  const top = parseFloat(getComputedStyle(probe).paddingTop) || 0
  probe.remove()
  return top
}

/**
 * In the apps, keeps the status and navigation bar icons readable over the
 * app's own theme, which follows the sun rather than the device's dark mode:
 * dark icons over the white day header, light ones at night. Where the page
 * isn't drawn under the status bar (Android WebViews before Chromium 140,
 * which Capacitor pads), the bar shows the native background instead, which
 * follows the device, so the icons do too. Does nothing on the website, where
 * `theme-color` does the same job. @capacitor/core is loaded only in the apps,
 * so the website bundle doesn't grow.
 */
export async function setSystemBarsForTheme(night: boolean): Promise<void> {
  if (!isNativeApp()) return
  const { SystemBars, SystemBarsStyle } = await import('@capacitor/core')
  const themed = night ? SystemBarsStyle.Dark : SystemBarsStyle.Light
  await SystemBars.setStyle({
    style: safeAreaTop() > 0 ? themed : SystemBarsStyle.Default,
  })
}
