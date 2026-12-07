/**
 * The published data on the site. The iOS and Android apps read it from here,
 * so they get every Publish without a new app release, and the LiDAR files
 * (trees.json, buildings.json, bridge-mesh.json) that only the Pages deploy
 * copies in. GitHub Pages serves it with `Access-Control-Allow-Origin: *`.
 */
export const LIVE_DATA_BASE = 'https://isroma.github.io/sol-y-cerveza/data/'

/**
 * Inside the iOS or Android app (Capacitor's runtime is on the global object).
 * Read without DOM types: this module is also compiled for the service worker
 * and the dev server.
 */
function inApp(): boolean {
  const capacitor: unknown = Reflect.get(globalThis, 'Capacitor')
  return (
    typeof capacitor === 'object' &&
    capacitor !== null &&
    'isNativePlatform' in capacitor &&
    typeof capacitor.isNativePlatform === 'function' &&
    capacitor.isNativePlatform() === true
  )
}

/** Where a data file loads from: the site's own data/ on the web, the live site in the apps. */
export function dataUrl(file: string, native = inApp()): string {
  return native ? `${LIVE_DATA_BASE}${file}` : `./data/${file}`
}
