import { dataUrl } from '../data/dataUrl.ts'
import type {
  FillExtrusionLayerSpecification,
  Map as MapLibreMap,
} from 'maplibre-gl'
import { EXTRUSION_OPACITY, RELIEF_ZOOM } from './camera.ts'
import { addExtrusionSource, type ExtrusionMap } from './extrusionSource.ts'
import { TREES } from './layerIds.ts'

/**
 * Deployed from the height-tiles branch; in dev, written by the pipeline
 * (trees.py). A compact format, decoded by extrusionCodec.ts.
 */
export const TREES_URL = dataUrl('trees.json')
/** A deeper sage than the parks (#C6E79A), so crowns stand out from the grass under them. */
export const TREE_COLOR = '#A8C98C'
/** Deciduous crowns in the leaf-off season (ADR-0007): the crown colour faded towards grey, bare branches that still read as trees, not buildings. */
export const BARE_TREE_COLOR = '#C5CCB3'

/**
 * The map's global state that is true while deciduous crowns are bare
 * (`setLeafOff`). A state rather than a paint change, so the night paint
 * (night.ts) restores the same expression in the morning.
 */
export const LEAF_OFF_STATE = 'leafOff'

/**
 * Tree crowns from the LiDAR, extruded in height bands (each feature's `b`
 * base and `h` top, in metres), with the 3D buildings and under them in the
 * layer order. MapLibre fetches and tiles the file in its worker. Deciduous
 * crowns (`d: 1`) are drawn bare while LEAF_OFF_STATE is true.
 */
export const TREE_LAYER: FillExtrusionLayerSpecification = {
  id: TREES,
  type: 'fill-extrusion',
  source: TREES,
  minzoom: RELIEF_ZOOM,
  paint: {
    'fill-extrusion-color': [
      'case',
      [
        'all',
        ['==', ['global-state', LEAF_OFF_STATE], true],
        ['==', ['get', 'd'], 1],
      ],
      BARE_TREE_COLOR,
      TREE_COLOR,
    ],
    'fill-extrusion-opacity': EXTRUSION_OPACITY,
    'fill-extrusion-base': ['get', 'b'],
    'fill-extrusion-height': ['get', 'h'],
    'fill-extrusion-vertical-gradient': true,
  },
}

/** Adds the crowns, drawn before the layer `before` (the 3D buildings) when given. */
export function addTreeCrowns(
  map: ExtrusionMap & Pick<MapLibreMap, 'addLayer'>,
  before: string | undefined,
) {
  // Without the file (offline, nothing cached) the map just has no crowns.
  void addExtrusionSource(map, TREES, TREES_URL)
  map.addLayer(TREE_LAYER, before)
}

/** Draws deciduous crowns bare (true) or in leaf. */
export function setLeafOff(
  map: Pick<MapLibreMap, 'setGlobalStateProperty'>,
  leafOff: boolean,
) {
  map.setGlobalStateProperty(LEAF_OFF_STATE, leafOff)
}
