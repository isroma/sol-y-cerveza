import { isNativeApp } from './systemBars.ts'

/** A position as [longitude, latitude]. */
export type Fix = [number, number]

export type LocationHandlers = {
  onFix: (fix: Fix) => void
  /** `denied` is true when the visitor refused the location permission. */
  onError: (denied: boolean) => void
}

const OPTIONS = { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }

/** Whether the locate button can work here at all. */
export function canLocate(): boolean {
  return isNativeApp() || 'geolocation' in navigator
}

/**
 * What the device says about location here, without asking. `unknown` is
 * "not decided" and also "can't tell": iOS browsers answer `prompt` on every
 * fresh page load until the page itself asks (WebKit, #610), even after the
 * visitor allowed it. useLocate decides what to do with it.
 */
export type LocationPermission = 'granted' | 'denied' | 'unknown'

const PERMISSION: Record<string, LocationPermission> = {
  granted: 'granted',
  denied: 'denied',
}

export async function locationPermission(): Promise<LocationPermission> {
  try {
    if (isNativeApp()) {
      const { Geolocation } = await import('@capacitor/geolocation')
      const { location, coarseLocation } = await Geolocation.checkPermissions()
      // Precise or approximate: either places the map.
      if (location === 'granted' || coarseLocation === 'granted')
        return 'granted'
      return PERMISSION[location] ?? 'unknown'
    }
    if (!('geolocation' in navigator)) return 'denied'
    if (!navigator.permissions) return 'unknown'
    const { state } = await navigator.permissions.query({ name: 'geolocation' })
    return PERMISSION[state] ?? 'unknown'
  } catch {
    return 'unknown'
  }
}

/** The plugin's errors are plain messages ("Location permission was denied"). */
function isDenied(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /denied|permission/i.test(message)
}

/**
 * Follows the device's position until the returned function is called. On
 * the website this is `navigator.geolocation`. In the apps it is the native
 * plugin (@capacitor/geolocation, loaded only there): through the WebView,
 * iOS would ask twice, once for the app and once more for "localhost".
 */
export function watchLocation({
  onFix,
  onError,
}: LocationHandlers): () => void {
  if (!isNativeApp()) {
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => onFix([coords.longitude, coords.latitude]),
      (error) => onError(error.code === error.PERMISSION_DENIED),
      OPTIONS,
    )
    return () => navigator.geolocation.clearWatch(id)
  }
  let stopped = false
  let clear = () => {}
  import('@capacitor/geolocation')
    .then(async ({ Geolocation }) => {
      const id = await Geolocation.watchPosition(OPTIONS, (position, error) => {
        if (position)
          onFix([position.coords.longitude, position.coords.latitude])
        else onError(isDenied(error))
      })
      clear = () => void Geolocation.clearWatch({ id })
      if (stopped) clear()
    })
    .catch((error: unknown) => onError(isDenied(error)))
  return () => {
    stopped = true
    clear()
  }
}
