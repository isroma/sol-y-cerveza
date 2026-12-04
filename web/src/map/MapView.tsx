import { BridgeMeshLayer } from './bridgeMesh.ts'
import {
  Map as MapLibreMap,
  Marker,
  prewarm,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl'
import './maplibre.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BASEMAP_STYLE_URL } from '../config.ts'
import { markMapDrawn } from '../registerServiceWorker.ts'
import type { LatLon } from '../data/terraces.ts'
import type { SunPosition } from '../sun/sunState.ts'
import type { VenueStatus } from '../sun/venueStatus.ts'
import { cardFolded, pitchForZoom } from './camera.ts'
import { fitCard, focusVenue, pendingFolds, sizeCard } from './cardFit.ts'
import { addDotLayers, DOTS_SOURCE } from './dotLayers.ts'
import { dotsUpdate } from './dots.ts'
import {
  addTerraceNameLayers,
  hideTerraceName,
  NAMES_SOURCE,
  terraceNamesData,
  updateTerraceNames,
} from './terraceNames.ts'
import { highlightedIds, OVERVIEW_ZOOM } from './highlights.ts'
import { MapControls } from './MapControls.tsx'
import { createNightSwitch, nightDepth } from './night.ts'
import { PinCard } from './PinCard.tsx'
import { INITIAL_ZOOM, MAP_OPTIONS } from './mapOptions.ts'
import { parseBasemapStyle, sunLight, sunlitStyle } from './mapStyle.ts'
import { badgeScale, createPin, priceTabReach, updatePin } from './pins.ts'
import {
  badgePriceText,
  canaPrice,
  pricedBadges,
  priceScore,
  sunLeft,
  type BadgePrice,
} from './badgePrices.ts'
import { shownPrices, useCrowdPrices } from '../prices/crowd.ts'
import { PrismShadowLayer } from './prismShadows.ts'
import {
  addLidarBuildings,
  hideBasemapBuildings,
  LIDAR_BUILDINGS,
} from './lidarBuildings.ts'
import { hintPin } from './hintPin.ts'
import { TREES } from './layerIds.ts'
import { addTreeCrowns, setLeafOff } from './treeCrowns.ts'

// MapLibre looks for its worker next to its own module, which bundling breaks.
// Let Vite bundle the worker and tell MapLibre where it ended up.
setWorkerUrl(workerUrl)
// Start the worker now, so its download and compile overlap the basemap style
// fetch instead of waiting for the Map to be constructed. The worker then
// stays for the page's lifetime, which the app (one map) wants anyway.
prewarm()

/** Sun shadows of the LiDAR buildings and trees, cast on the GPU (prismShadows.ts). */
const SHADOWS = 'building-shadows'
const BRIDGE_MESH = 'bridge-mesh'

/** Close enough to place a venue within a few metres (the report picker). */
const PICK_ZOOM = 18

type Props = {
  statuses: readonly VenueStatus[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  sun: SunPosition
  /** Chosen minute of the day, for the sun left in the selected venue's card. */
  minutes: number
  /** Today's sunset, for the card's sun bar. */
  sunset: number | null
  attribution: readonly string[]
  /** The data has leaf-off horizons (ADR-0007). */
  leafOffTrees?: boolean
  /**
   * Today the list uses those horizons (1 Dec to 15 Mar): deciduous crowns
   * are drawn bare and cast no shadow.
   */
  leafOff?: boolean
  /** While set, gets the map's centre now and as the map moves (the report picker). */
  onCenterChange?: (center: LatLon) => void
  /** Centres the map here, zoomed in to place a point (the report picker). */
  flyTo?: LatLon | null
  /** First visit: one badge in view pulses with "Toca un bar" (#545). */
  hintTap?: boolean
}

/** How long the card takes to shrink back into its badge (see .is-closing). */
const CARD_CLOSE_MS = 220

type PinEntry = { marker: Marker; el: HTMLButtonElement }

export function MapView({
  statuses,
  selectedId,
  onSelect,
  sun,
  minutes,
  sunset,
  attribution,
  leafOffTrees = false,
  leafOff = false,
  onCenterChange,
  flyTo = null,
  hintTap = false,
}: Props) {
  // The selected badge opens into a card below it, as its own marker.
  const cardEl = useMemo(() => {
    const el = document.createElement('div')
    el.className = 'pin-card-marker'
    return el
  }, [])
  const cardMarkerRef = useRef<Marker | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const pinsRef = useRef(new Map<string, PinEntry>())
  /** What the dots source holds now (see dotsUpdate). */
  const dotsKeyRef = useRef<string | null>(null)
  const onSelectRef = useRef(onSelect)
  const onCenterChangeRef = useRef(onCenterChange)
  const sunRef = useRef(sun)
  const leafOffRef = useRef(leafOff)
  const prismLayerRef = useRef<PrismShadowLayer | null>(null)
  const bridgeLayerRef = useRef<BridgeMeshLayer | null>(null)
  /** buildings.json loaded: the basemap's 3D buildings are hidden. */
  const lidarLoadedRef = useRef(false)
  const nightSwitchRef = useRef<((depth: number | null) => void) | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [overview, setOverview] = useState(INITIAL_ZOOM < OVERVIEW_ZOOM)
  const [folded, setFolded] = useState(cardFolded(INITIAL_ZOOM))
  const depth = nightDepth(sun.altitude)
  const night = depth !== null
  const highlighted = useMemo(() => highlightedIds(statuses), [statuses])
  // Caña prices for the badges: the card's prices (curated, owner, visitors).
  const crowd = useCrowdPrices()
  const canaPrices = useMemo(() => {
    const result = new Map<string, BadgePrice>()
    for (const s of statuses) {
      if (!s.hasTerrace) continue
      const price = canaPrice(
        shownPrices(s.venue.id, s.venue.prices ?? [], crowd),
      )
      if (price) result.set(s.venue.id, price)
    }
    return result
  }, [statuses, crowd])
  // Bumped when the map stops moving: which badges show a price depends on
  // where they are on screen.
  const [viewTick, setViewTick] = useState(0)

  const selectedIdRef = useRef(selectedId)
  const statusesRef = useRef(statuses)

  useEffect(() => {
    onSelectRef.current = onSelect
    onCenterChangeRef.current = onCenterChange
    selectedIdRef.current = selectedId
    statusesRef.current = statuses
  }, [onSelect, onCenterChange, selectedId, statuses])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let map: MapLibreMap | null = null
    let cancelled = false
    const pins = pinsRef.current

    fetch(BASEMAP_STYLE_URL)
      .then(async (response) => {
        if (!response.ok)
          throw new Error(`basemap style: HTTP ${response.status}`)
        return parseBasemapStyle(await response.json())
      })
      .then((base) => {
        if (cancelled) return
        map = new MapLibreMap({
          container,
          style: sunlitStyle(base),
          ...MAP_OPTIONS,
          // The basemap credits live in the legend's info panel (MapControls).
          attributionControl: false,
        })
        sizeCard(cardEl, map.getZoom())
        map.touchPitch.disable()
        map.on('move', () => {
          if (!map) return
          const { lat, lng } = map.getCenter()
          onCenterChangeRef.current?.({ lat, lon: lng })
        })
        // Hovering a badge shows its name only where badges show prices (out
        // of the overview) and while the map rests (pins.css); set on the container, not through React, so a
        // pan doesn't re-render.
        const mapEl = map.getContainer()
        const namesOnHover = () =>
          mapEl.classList.toggle(
            'names-on-hover',
            (map?.getZoom() ?? 0) >= OVERVIEW_ZOOM,
          )
        namesOnHover()
        map.on('movestart', () => mapEl.classList.add('is-moving'))
        map.on('moveend', () => mapEl.classList.remove('is-moving'))
        map.on('zoom', (event) => {
          if (!map) return
          namesOnHover()
          setOverview(map.getZoom() < OVERVIEW_ZOOM)
          const zoom = map.getZoom()
          setFolded(cardFolded(zoom))
          // Every frame of a pinch: size and fade the card straight from the
          // zoom, without waiting for React.
          sizeCard(cardEl, zoom)
          // Follow user gestures live; camera animations pass their own pitch.
          if (event.originalEvent) map.setPitch(pitchForZoom(map.getZoom()))
        })
        map.on('moveend', () => setViewTick((t) => t + 1))
        map.on('zoomend', () => {
          if (!map) return
          const pitch = pitchForZoom(map.getZoom())
          if (Math.abs(map.getPitch() - pitch) > 0.5)
            map.easeTo({ pitch, duration: 300 })
        })
        /**
         * Adds the app's own sources and layers and applies the sun, the
         * night and the dots. Idempotent: it runs on load and again once a
         * lost WebGL context is restored, when MapLibre has rebuilt the
         * style from a snapshot that keeps sources and layers but drops
         * custom layers (the GPU shadows).
         */
        const setup = () => {
          if (!map) return
          // Ground shadows of the buildings and trees, under the 3D extrusions.
          if (!map.getLayer(SHADOWS)) {
            prismLayerRef.current ??= new PrismShadowLayer(SHADOWS)
            // Before it is added, so it builds its arrays once.
            prismLayerRef.current.setLeafOff(leafOffRef.current)
            map.addLayer(
              prismLayerRef.current,
              map.getLayer('building') ? 'building' : undefined,
            )
          }
          if (!map.getSource(DOTS_SOURCE))
            addDotLayers(map, (id) => onSelectRef.current(id))
          if (!map.getSource(NAMES_SOURCE))
            addTerraceNameLayers(map, (id) => onSelectRef.current(id))
          // The buildings and trees the shadows are cast from, at their
          // LiDAR heights (pipeline buildings.py and trees.py). The basemap's
          // buildings stand in until ours load, and for good if they don't
          // (offline with nothing cached): buildings without shadows.
          if (!map.getSource(LIDAR_BUILDINGS)) {
            const current = map
            void addLidarBuildings(
              map,
              map.getLayer('building-3d') ? 'building-3d' : undefined,
            ).then((loaded) => {
              if (!loaded || cancelled) return
              lidarLoadedRef.current = true
              hideBasemapBuildings(current)
            })
          } else if (lidarLoadedRef.current) hideBasemapBuildings(map)
          if (!map.getSource(TREES)) addTreeCrowns(map, LIDAR_BUILDINGS)
          // Puente Real's slanted pylon and cables, which extrusions can't
          // draw; it also hands the modelled bridges' roads to their decks.
          if (!map.getLayer(BRIDGE_MESH)) {
            bridgeLayerRef.current ??= new BridgeMeshLayer(BRIDGE_MESH)
            map.addLayer(bridgeLayerRef.current)
          }
          setLeafOff(map, leafOffRef.current)
          // Made once, from the day paint, and kept across a restore: the
          // snapshot holds whatever paint the night had set.
          nightSwitchRef.current ??= createNightSwitch(map, new Set([SHADOWS]))
          const sun = sunRef.current
          map.setLight(sunLight(sun))
          prismLayerRef.current?.setSun(sun)
          nightSwitchRef.current(nightDepth(sun.altitude))
          bridgeLayerRef.current?.setNight(nightDepth(sun.altitude))
          const dots = dotsUpdate(
            null,
            statusesRef.current,
            selectedIdRef.current,
          )
          const dotsSource = map.getSource<GeoJSONSource>(DOTS_SOURCE)
          if (dots && dotsSource) {
            void dotsSource.setData(dots.data)
            dotsKeyRef.current = dots.key
          }
        }
        // A LiDAR file that doesn't load is handled above (the basemap's
        // buildings stay); MapLibre would log it as an error. Others it logs.
        map.on('error', (event) => {
          const id = 'sourceId' in event ? event.sourceId : null
          if (id !== LIDAR_BUILDINGS && id !== TREES) console.error(event.error)
        })
        map.on('webglcontextrestored', () => {
          if (!map) return
          if (map.isStyleLoaded()) setup()
          else map.once('style.load', setup)
        })
        map.on('load', () => {
          if (!map) return
          setup()
          mapRef.current = map
          // Dev-only handle for debugging and visual checks from the console.
          if (import.meta.env.DEV) {
            ;(window as unknown as { __map?: MapLibreMap }).__map = map
          }
          setReady(true)
          markMapDrawn()
        })
      })
      .catch(() => {
        markMapDrawn()
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
      nightSwitchRef.current = null
      for (const { marker } of pins.values()) marker.remove()
      pins.clear()
      mapRef.current = null
      map?.remove()
    }
  }, [cardEl])

  // The report picker: its first centre, then flying to the venue to move.
  const tracking = onCenterChange !== undefined
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !tracking) return
    const { lat, lng } = map.getCenter()
    onCenterChangeRef.current?.({ lat, lon: lng })
  }, [ready, tracking])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !flyTo) return
    map.easeTo({
      center: [flyTo.lon, flyTo.lat],
      zoom: PICK_ZOOM,
      pitch: pitchForZoom(PICK_ZOOM),
      duration: 900,
    })
  }, [ready, flyTo])

  // Light the buildings from the sun's real position and cast their shadows.
  useEffect(() => {
    sunRef.current = sun
    const map = mapRef.current
    if (!ready || !map) return
    map.setLight(sunLight(sun))
    prismLayerRef.current?.setSun(sun)
  }, [ready, sun])

  // Bare deciduous crowns, without shadows, while the list uses leaf-off horizons.
  useEffect(() => {
    leafOffRef.current = leafOff
    const map = mapRef.current
    if (!ready || !map) return
    setLeafOff(map, leafOff)
    prismLayerRef.current?.setLeafOff(leafOff)
  }, [ready, leafOff])

  // A dark map at night.
  useEffect(() => {
    if (!ready) return
    nightSwitchRef.current?.(depth)
    bridgeLayerRef.current?.setNight(depth)
  }, [ready, depth])

  // Grey dots for venues without a terrace, sent only when they change (not
  // on every step of the time slider).
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const update = dotsUpdate(dotsKeyRef.current, statuses, selectedId)
    if (!update) return
    const source = map.getSource<GeoJSONSource>(DOTS_SOURCE)
    if (!source) return
    void source.setData(update.data)
    dotsKeyRef.current = update.key
  }, [ready, statuses, selectedId])

  // Pins for terraces.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return

    const pins = pinsRef.current
    const wanted = new Map(
      statuses.filter((s) => s.hasTerrace).map((s) => [s.venue.id, s]),
    )
    // Prices only on full-size badges, and in a crowd only on the best value
    // (most sun still to come per euro); the selected one shows its card.
    const priced = overview
      ? new Set<string>()
      : pricedBadges(
          [...canaPrices].flatMap(([id, price]) => {
            const status = wanted.get(id)
            if (!status || id === selectedId) return []
            const at = status.venue.terrace ?? status.venue.venue
            const { x, y } = map.project([at.lon, at.lat])
            return [
              {
                id,
                x,
                y,
                score: priceScore(
                  sunLeft(status.timeline, minutes),
                  price.cents,
                ),
                tab: priceTabReach(
                  pinsRef.current.get(id)?.el,
                  badgePriceText(price),
                ),
                scale: badgeScale(status),
              },
            ]
          }),
        )
    for (const [id, entry] of pins) {
      if (!wanted.has(id)) {
        entry.marker.remove()
        pins.delete(id)
      }
    }
    for (const [id, status] of wanted) {
      let entry = pins.get(id)
      if (!entry) {
        const el = createPin(
          () => {
            // Tapping the selected badge (folded in the overview) zooms back
            // in to open its card.
            const current = statusesRef.current.find((s) => s.venue.id === id)
            if (id === selectedIdRef.current && current)
              focusVenue(map, current)
            else onSelectRef.current(id)
          },
          // The label hides only when the tab shows the name (pins.css).
          (target, hovered) =>
            hideTerraceName(
              map,
              target.dataset['venueId'] ?? id,
              hovered &&
                map.getContainer().matches('.names-on-hover:not(.is-moving)') &&
                !map.getContainer().closest('.map-wrap.has-card'),
            ),
        )
        el.dataset['venueId'] = id
        const position = status.venue.terrace ?? status.venue.venue
        const marker = new Marker({ element: el, anchor: 'bottom' })
          .setLngLat([position.lon, position.lat])
          .addTo(map)
        entry = { marker, el }
        pins.set(id, entry)
      }
      updatePin(
        entry.el,
        status,
        id === selectedId,
        canaPrices.get(id) ?? null,
        priced.has(id),
      )
      const top = highlighted.has(id)
      entry.el.classList.toggle('pin-marker--top', top)
      // A badge showing its price sits above its neighbours, so none covers it.
      entry.el.style.zIndex =
        id === selectedId
          ? '4'
          : top || priced.has(id)
            ? '3'
            : status.category === 'sun' || status.category === 'soon'
              ? '2'
              : '1'
    }
    // Names beside the badges, and a clean far background (terraceNames.ts).
    updateTerraceNames(
      map,
      terraceNamesData(statuses, selectedId, priced),
      statuses
        .filter((s) => !s.hasTerrace)
        .map((s) => ({
          id: s.venue.id,
          lon: s.venue.venue.lon,
          lat: s.venue.venue.lat,
        })),
    )
  }, [
    ready,
    statuses,
    selectedId,
    highlighted,
    canaPrices,
    overview,
    minutes,
    viewTick,
  ])

  // First visit: "Toca un bar" on one badge in view, until a card opens
  // (hintPin.ts, pins.css). It moves only when its badge leaves the view.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !hintTap) return
    const pins = pinsRef.current
    let current: string | null = null
    const place = () => {
      const { clientWidth, clientHeight } = map.getContainer()
      current = hintPin(
        statusesRef.current.flatMap((s) => {
          if (!pins.has(s.venue.id)) return []
          const at = s.venue.terrace ?? s.venue.venue
          const { x, y } = map.project([at.lon, at.lat])
          return [{ id: s.venue.id, x, y, sunny: s.category === 'sun' }]
        }),
        clientWidth,
        clientHeight,
        current,
      )
      for (const [id, entry] of pins)
        entry.el.classList.toggle('pin-marker--hint', id === current)
    }
    place()
    map.on('moveend', place)
    return () => {
      map.off('moveend', place)
      for (const entry of pins.values())
        entry.el.classList.remove('pin-marker--hint')
    }
  }, [ready, hintTap, statuses])

  const selectedStatus = statuses.find((s) => s.venue.id === selectedId) ?? null

  // The last card shown stays a moment after deselecting, to shrink back
  // into its badge.
  const [lastCard, setLastCard] = useState<VenueStatus | null>(null)
  if (selectedStatus && selectedStatus !== lastCard) setLastCard(selectedStatus)
  const cardStatus = selectedStatus ?? lastCard
  const closing = !selectedStatus && lastCard !== null

  useLayoutEffect(() => {
    cardEl.classList.toggle('is-closing', closing)
    if (!closing) return
    const timer = setTimeout(() => setLastCard(null), CARD_CLOSE_MS)
    return () => clearTimeout(timer)
  }, [closing, cardEl])

  // Place the card so its badge tab sits exactly on the selected badge (or dot).
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !cardStatus) {
      cardMarkerRef.current?.remove()
      cardMarkerRef.current = null
      return
    }
    const position = cardStatus.venue.terrace ?? cardStatus.venue.venue
    // The tab's badge centre is 37 px below the card's top; a terrace badge
    // centre is 27 px above its point, a dot is centred on it.
    const offset: [number, number] = [0, cardStatus.hasTerrace ? -64 : -37]
    if (!cardMarkerRef.current) {
      cardMarkerRef.current = new Marker({
        element: cardEl,
        anchor: 'top',
        offset,
      })
        .setLngLat([position.lon, position.lat])
        .addTo(map)
    } else {
      cardMarkerRef.current
        .setOffset(offset)
        .setLngLat([position.lon, position.lat])
    }
  }, [ready, cardStatus, cardEl])

  // Bring the selected venue into view when the selection changes. A venue
  // from a shared link may be selected before the data arrives: wait for it.
  const lastSelected = useRef<string | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || selectedId === lastSelected.current) return
    const status = statuses.find((s) => s.venue.id === selectedId)
    if (selectedId !== null && !status) return
    lastSelected.current = selectedId
    if (!status) return
    focusVenue(map, status)
    // Once there, make sure the whole card is visible and usable.
    map.once('moveend', () => {
      const wrap = containerRef.current?.parentElement
      if (wrap) fitCard(map, cardEl, wrap)
    })
  }, [ready, selectedId, statuses, cardEl])

  // Keep the card in view when it grows (price form, longer names).
  useEffect(() => {
    const map = mapRef.current
    const wrap = containerRef.current?.parentElement
    if (!ready || !map || !wrap || !selectedId) return
    let frame = 0
    let waiting = false
    // While a row of the card's back folds, the pan started with it already
    // fits the card for where it is going: no refits until it ends.
    let foldEnd = 0
    let foldTimer = 0
    const anchor = () => cardMarkerRef.current?.getLngLat()
    const fit = () => {
      waiting = false
      const at = anchor()
      fitCard(map, cardEl, wrap, at ? { anchor: at } : {})
    }
    const refit = () => {
      if (performance.now() < foldEnd) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!map.isMoving()) fit()
        // Moving (a pan, or the visitor): fit again once it ends.
        else if (!waiting) {
          waiting = true
          map.once('moveend', fit)
        }
      })
    }
    const observer = new ResizeObserver(refit)
    // A capped card keeps its size when its content changes (turning to the
    // back): refit then too, so it gets the room the new content needs.
    const content = new MutationObserver(refit)
    // A row of the card's back starts folding open or shut: fit at once for
    // the height it is going to, panning with the fold's own duration and
    // curve, so the card's edge never runs past the free space while it
    // grows. Only class changes of the folds themselves do anything here.
    const folds = new MutationObserver((records) => {
      const changed = records.some(
        (record) =>
          record.target instanceof HTMLElement &&
          record.target.dataset['fold'] !== undefined,
      )
      if (!changed) return
      const { delta, motion } = pendingFolds(cardEl)
      if (!motion) return
      const at = anchor()
      fitCard(map, cardEl, wrap, {
        grow: delta,
        motion,
        ...(at ? { anchor: at } : {}),
      })
      foldEnd = performance.now() + motion.duration
      clearTimeout(foldTimer)
      foldTimer = window.setTimeout(refit, motion.duration + 20)
    })
    const card = cardEl.querySelector('.pin-card')
    if (card) {
      observer.observe(card)
      content.observe(card, { childList: true, subtree: true })
      folds.observe(card, {
        attributes: true,
        attributeFilter: ['class'],
        subtree: true,
      })
    }
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(foldTimer)
      map.off('moveend', fit)
      observer.disconnect()
      content.disconnect()
      folds.disconnect()
    }
  }, [ready, selectedId, cardEl])

  return (
    <div
      className={`map-wrap${overview ? ' is-overview' : ''}${night ? ' is-night' : ''}${folded ? ' is-card-folded' : ''}${selectedStatus && !folded ? ' has-card' : ''}`}
    >
      <div
        ref={containerRef}
        className="terrace-map"
        role="region"
        aria-label="Mapa de terrazas de Badajoz"
      />
      {failed && (
        <p className="map-error" role="alert">
          No se ha podido cargar el mapa.
        </p>
      )}
      <MapControls
        mapRef={mapRef}
        ready={ready}
        attribution={attribution}
        leafOffTrees={leafOffTrees}
      />
      {cardStatus &&
        createPortal(
          <PinCard
            key={cardStatus.venue.id}
            status={cardStatus}
            minutes={minutes}
            sunset={sunset}
          />,
          cardEl,
        )}
    </div>
  )
}
