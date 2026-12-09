import { Marker, type Map as MapLibreMap } from 'maplibre-gl'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { insideBadajoz } from '../data/geo.ts'
import {
  canLocate,
  locationPermission,
  type LocationPermission,
  watchLocation,
  type Fix,
} from '../native/location.ts'
import { track } from '../telemetry.ts'
import { browserStorage } from '../ui/firstVisit.ts'
import { pitchForZoom } from './camera.ts'
import { locatedBefore, rememberLocated } from './locatedBefore.ts'

/** Where the locate button takes you: a few streets around the dot. */
export const LOCATE_ZOOM = 17
/**
 * Where the map opens when it already knows where you are: the streets
 * around you, tilted into the 3D view (camera.ts), like a phone map opening
 * on your dot.
 */
export const START_ZOOM = 16

const OUTSIDE = 'Estás fuera de Badajoz: de momento solo cubrimos Badajoz.'
const NO_FIX = 'No hemos podido obtener tu ubicación.'

/**
 * `button`: the visitor tapped "Mi ubicación", so say what went wrong.
 * `start`: the map opening on you, quietly, and only until you move it.
 */
type Mode = 'button' | 'start'

type Options = {
  mapRef: RefObject<MapLibreMap | null>
  ready: boolean
  /**
   * Open on the visitor when location is already allowed. False for a shared
   * venue's link, and once a venue is selected.
   */
  startOnUser: boolean
}

function isInside([lon, lat]: Fix): boolean {
  return insideBadajoz({ lat, lon })
}

function flyTo(map: MapLibreMap, center: Fix, zoom: number) {
  map.flyTo({ center, zoom, pitch: pitchForZoom(zoom), duration: 1200 })
}

/**
 * The location dot and the camera moves around it: the locate button, and
 * the map opening on you when you are in Badajoz and have allowed location
 * before. A first visit never asks: only the button does (see opensOnUser).
 */
export function useLocate({ mapRef, ready, startOnUser }: Options) {
  const [error, setError] = useState<string | null>(null)
  const dot = useUserDot()
  // The last fix, and the watch that keeps the dot following you.
  const lastFix = useRef<Fix | null>(null)
  const stopWatch = useRef<(() => void) | null>(null)
  const mode = useRef<Mode>('button')
  const startWantedRef = useStartWanted(startOnUser)

  const map = useCallback(
    () => (ready ? mapRef.current : null),
    [mapRef, ready],
  )

  const stopWatching = useCallback(() => {
    stopWatch.current?.()
    stopWatch.current = null
  }, [])

  const flyToUser = useCallback(
    (fix: Fix) => {
      const m = map()
      if (!m) return
      if (isInside(fix)) flyTo(m, fix, LOCATE_ZOOM)
      else setError(OUTSIDE)
    },
    [map],
  )

  const onFirstFix = useCallback(
    (fix: Fix) => {
      const m = map()
      rememberLocated(browserStorage(), true)
      if (mode.current === 'button') flyToUser(fix)
      else if (m && startWantedRef.current && isInside(fix))
        flyTo(m, fix, START_ZOOM)
      startWantedRef.current = false
    },
    [map, flyToUser, startWantedRef],
  )

  const onFix = useCallback(
    (fix: Fix) => {
      const m = map()
      if (!m) return
      const first = lastFix.current === null
      lastFix.current = fix
      dot.show(m, fix)
      if (first) onFirstFix(fix)
    },
    [map, onFirstFix, dot],
  )

  const onError = useCallback(
    (denied: boolean) => {
      // A lost signal while following keeps the last dot; anything else
      // stops, so the next tap asks again.
      if (lastFix.current && !denied) return
      if (denied) rememberLocated(browserStorage(), false)
      stopWatching()
      lastFix.current = null
      dot.hide()
      if (mode.current === 'button') setError(NO_FIX)
    },
    [stopWatching, dot],
  )

  const startWatch = useCallback(
    (next: Mode) => {
      mode.current = next
      stopWatch.current = watchLocation({ onFix, onError })
    },
    [onFix, onError],
  )

  useEffect(() => stopWatching, [stopWatching])
  useOpenOnUser({ map, startWantedRef, begin: startWatch, watching: stopWatch })

  // The first tap starts following you; later taps centre the map on the dot.
  const locate = () => {
    track('locate')
    setError(null)
    startWantedRef.current = false
    if (!canLocate()) {
      setError('Tu navegador no permite localizarte.')
      return
    }
    if (stopWatch.current === null) startWatch('button')
    else if (lastFix.current) flyToUser(lastFix.current)
    // Still waiting for the opening fix: it now flies like a tap.
    else mode.current = 'button'
  }

  return { locate, error, clearError: () => setError(null) }
}

/**
 * Whether opening on the visitor is still wanted: off for good once they
 * pick a venue, move the map or tap the locate button.
 */
function useStartWanted(startOnUser: boolean): RefObject<boolean> {
  const wanted = useRef(startOnUser)
  useEffect(() => {
    if (!startOnUser) wanted.current = false
  }, [startOnUser])
  return wanted
}

/** The dot that marks you on the map. */
function useUserDot() {
  const marker = useRef<Marker | null>(null)
  return useMemo(
    () => ({
      show(m: MapLibreMap, fix: Fix) {
        if (!marker.current) {
          const el = document.createElement('div')
          el.className = 'user-dot'
          marker.current = new Marker({ element: el })
        }
        marker.current.setLngLat(fix).addTo(m)
      },
      hide() {
        marker.current?.remove()
        marker.current = null
      },
    }),
    [],
  )
}

type OpenOnUser = {
  map: () => MapLibreMap | null
  startWantedRef: RefObject<boolean>
  begin: (mode: Mode) => void
  watching: RefObject<(() => void) | null>
}

/**
 * Whether the map opens on the visitor: when location is allowed, and where
 * the browser can't tell (iOS, #610) when this device located them before.
 * That may show the system prompt on load, but only to a visitor who chose
 * to use their location here; a first visit never asks.
 */
export function opensOnUser(
  permission: LocationPermission,
  locatedHereBefore: boolean,
): boolean {
  return (
    permission === 'granted' || (permission === 'unknown' && locatedHereBefore)
  )
}

/**
 * Once the map is up, follow the visitor when opensOnUser says so, unless
 * they move the map first (a gesture, not our own camera moves).
 */
function useOpenOnUser({ map, startWantedRef, begin, watching }: OpenOnUser) {
  useEffect(() => {
    const m = map()
    if (!m || !startWantedRef.current) return
    let cancelled = false
    const moved = (event: { originalEvent?: unknown }) => {
      if (event.originalEvent) startWantedRef.current = false
    }
    m.on('movestart', moved)
    void locationPermission().then((permission) => {
      const open = opensOnUser(permission, locatedBefore(browserStorage()))
      if (cancelled || !open || !startWantedRef.current) return
      if (watching.current === null) begin('start')
    })
    return () => {
      cancelled = true
      m.off('movestart', moved)
    }
  }, [map, startWantedRef, begin, watching])
}
