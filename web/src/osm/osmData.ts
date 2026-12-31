import * as z from 'zod/mini'

/** data/osm.json (pipeline/src/solycerveza/osm_diff.py, ADR-0019). */
const kind = z.enum([
  'terrace',
  'seating',
  'move',
  'no_terrace',
  'closed',
  'missing',
])
export type OsmKind = z.infer<typeof kind>

const item = z.object({
  kind,
  name: z.string(),
  osm: z.optional(z.string().check(z.regex(/^(node|way)\/\d+$/))),
  lat: z.number(),
  lon: z.number(),
  reviewed: z.string(),
  osm_value: z.optional(z.string()),
  distance_m: z.optional(z.number()),
})
export type OsmItem = z.infer<typeof item>

export const osmDiffSchema = z.object({
  version: z.literal(1),
  checked: z.string(),
  items: z.array(item),
})
export type OsmDiff = z.infer<typeof osmDiffSchema>

const OSM = 'https://www.openstreetmap.org'

/** What each kind asks of whoever maps, in the page's order. */
export const KINDS: readonly {
  kind: OsmKind
  title: string
  todo: string
}[] = [
  {
    kind: 'terrace',
    title: 'Tiene terraza',
    todo: 'Añade outdoor_seating=yes al local.',
  },
  {
    kind: 'seating',
    title: 'Terraza separada del local',
    todo: 'Añade un punto leisure=outdoor_seating donde están las mesas.',
  },
  {
    kind: 'move',
    title: 'Local mal situado',
    todo: 'Mueve el punto del local a su entrada.',
  },
  {
    kind: 'no_terrace',
    title: 'Sin terraza',
    todo: 'Si no hay mesas fuera, pon outdoor_seating=no.',
  },
  {
    kind: 'closed',
    title: 'Cerrado o no es un bar',
    todo: 'Compruébalo en persona; si ha cerrado, márcalo como cerrado (por ejemplo, disused:amenity).',
  },
  {
    kind: 'missing',
    title: 'Falta en OSM',
    todo: 'Compruébalo en persona y, si existe, añádelo.',
  },
]

/** What the map link shows: the spot this item is about. */
const PLACE_LABEL: Record<OsmKind, string> = {
  terrace: 'Ver en el mapa',
  seating: 'Ver dónde están las mesas',
  move: 'Ver dónde debería estar',
  no_terrace: 'Ver en el mapa',
  closed: 'Ver en el mapa',
  missing: 'Ver dónde está',
}

/** Links for one item on openstreetmap.org: the element, its editor, the place. */
export function links(entry: OsmItem): { label: string; href: string }[] {
  const at = `${entry.lat}/${entry.lon}`
  const place = {
    label: PLACE_LABEL[entry.kind],
    href: `${OSM}/?mlat=${entry.lat}&mlon=${entry.lon}#map=20/${at}`,
  }
  if (!entry.osm) {
    return [
      place,
      { label: 'Añadirlo en OSM', href: `${OSM}/edit#map=20/${at}` },
    ]
  }
  const [type, id] = entry.osm.split('/')
  return [
    { label: 'Ver ficha en OSM', href: `${OSM}/${entry.osm}` },
    { label: 'Editar en OSM', href: `${OSM}/edit?${type}=${id}` },
    place,
  ]
}

/** The one-line detail under an item, from OSM's value or the distance. */
export function detail(entry: OsmItem): string | null {
  if (entry.distance_m !== undefined)
    return `El punto de OSM está a ${entry.distance_m} m de donde debería.`
  if (entry.osm_value !== undefined)
    return `OSM dice ahora outdoor_seating=${entry.osm_value}.`
  return null
}

export async function loadOsmDiff(
  fetcher: typeof fetch = fetch,
): Promise<OsmDiff> {
  const response = await fetcher('../data/osm.json')
  if (!response.ok) throw new Error(`osm.json: HTTP ${response.status}`)
  return osmDiffSchema.parse(await response.json())
}
