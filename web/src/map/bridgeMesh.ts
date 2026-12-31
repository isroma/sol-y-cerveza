import { dataUrl } from '../data/dataUrl.ts'
import type {
  ExpressionSpecification,
  FilterSpecification,
  Map as MapLibreMap,
} from 'maplibre-gl'
import * as z from 'zod/mini'
import { RELIEF_ZOOM } from './camera.ts'

/**
 * The four bridges over the Guadiana, measured from the LiDAR and OSM: each
 * one's deck, ramps and streets, which bridgeGeometry.ts builds the smooth
 * bridges from, and the outlines of the decks, where the basemap's own bridge
 * roads are hidden. Written by the pipeline (bridges.py) and deployed from the
 * height-tiles branch, like buildings.json.
 */
export const BRIDGE_MESH_URL = dataUrl('bridge-mesh.json')

const Pair = z.tuple([z.number(), z.number()])

const BridgeSchema = z.object({
  kind: z.enum(['palmas', 'universidad', 'autonomia', 'real']),
  /** The first end, on the centre line; `along` points to the other (x east, y south). */
  origin: Pair,
  along: Pair,
  /** Metres. */
  length: z.number(),
  width: z.number(),
  height: z.number(),
  /** At the first end and at the other: how long the deck eases down, and runs on. */
  ramps: Pair,
  extend: Pair,
  /** Each street on the deck: [metres along, metres across] points. */
  streets: z.array(
    z.object({
      class: z.enum(['trunk', 'secondary', 'path']),
      line: z.array(Pair),
    }),
  ),
  pylon: z.optional(z.object({ at: z.number(), height: z.number() })),
})
export type Bridge = z.infer<typeof BridgeSchema>

const BridgesFile = z.object({
  v: z.literal(2),
  bridges: z.array(BridgeSchema),
  decks: z.array(z.array(z.array(Pair))),
})
export type Bridges = z.infer<typeof BridgesFile>

export function parseBridges(raw: unknown): Bridges {
  return BridgesFile.parse(raw)
}

/** The decks are drawn from here: halfway through the 3D buildings' fade-in. */
export const DECKS_ZOOM = RELIEF_ZOOM + 0.15

/** The bridges fade in with the 3D buildings (EXTRUSION_OPACITY). */
export function bridgeOpacity(zoom: number): number {
  return Math.min(1, Math.max(0, (zoom - RELIEF_ZOOM) / 0.3))
}

type Filter = FilterSpecification | null

/** An expression filter (not a legacy one): its operands are expressions or values. */
function isExpression(
  filter: FilterSpecification,
): filter is ExpressionSpecification {
  return Array.isArray(filter) && filter.length > 1 && Array.isArray(filter[1])
}

/**
 * The basemap filters that hand the modelled bridges' roads over to our
 * decks: the bridge road lines inside `decks` are skipped, and the hatched
 * bridge areas (OSM man_made=bridge) everywhere, since `within` takes no
 * polygons. Under a raised deck both showed. `original` is each layer's own
 * filter (a legacy one is left as it is).
 */
export function bridgeRoadFilter(
  id: string,
  original: Filter,
  decks: Bridges['decks'],
): Filter {
  const skip: ExpressionSpecification =
    id === 'road_area_pattern'
      ? ['!=', ['get', 'class'], 'bridge']
      : ['!', ['within', { type: 'MultiPolygon', coordinates: decks }]]
  if (original === null || original === true) return skip
  return isExpression(original) ? ['all', original, skip] : original
}

/** The basemap layers bridgeRoadFilter changes. */
export function isBridgeRoadLayer(id: string, type: string): boolean {
  return (
    (type === 'line' && id.startsWith('bridge_')) || id === 'road_area_pattern'
  )
}

/**
 * Hands the bridge roads to the decks from DECKS_ZOOM, and back below it,
 * where no 3D is drawn. Returns a function that undoes it.
 */
export function followZoom(map: MapLibreMap, decks: Bridges['decks']) {
  const layers = map
    .getStyle()
    .layers.filter((layer) => isBridgeRoadLayer(layer.id, layer.type))
    .map((layer): [string, Filter] => [
      layer.id,
      map.getFilter(layer.id) ?? null,
    ])
  let hidden: boolean | null = null
  const update = () => {
    const hide = map.getZoom() >= DECKS_ZOOM
    if (hide === hidden) return
    hidden = hide
    for (const [id, original] of layers)
      map.setFilter(id, hide ? bridgeRoadFilter(id, original, decks) : original)
  }
  update()
  map.on('zoom', update)
  return () => {
    map.off('zoom', update)
    for (const [id, original] of layers)
      if (map.getLayer(id)) map.setFilter(id, original)
  }
}
