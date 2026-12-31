import { describe, expect, it } from 'vitest'
import { detail, links, loadOsmDiff, osmDiffSchema } from './osmData.ts'

const place = { lat: 38.8787, lon: -6.9554, reviewed: '2026-11-23' }

describe('links', () => {
  it('views and edits an OSM element', () => {
    expect(
      links({ kind: 'terrace', name: 'Bar', osm: 'node/5', ...place }),
    ).toEqual([
      {
        label: 'Ver ficha en OSM',
        href: 'https://www.openstreetmap.org/node/5',
      },
      {
        label: 'Editar en OSM',
        href: 'https://www.openstreetmap.org/edit?node=5',
      },
      {
        label: 'Ver en el mapa',
        href: 'https://www.openstreetmap.org/?mlat=38.8787&mlon=-6.9554#map=20/38.8787/-6.9554',
      },
    ])
  })

  it('edits at the place for a venue OSM lacks', () => {
    expect(
      links({ kind: 'missing', name: 'Bar', ...place }).map((l) => l.href),
    ).toEqual([
      'https://www.openstreetmap.org/?mlat=38.8787&mlon=-6.9554#map=20/38.8787/-6.9554',
      'https://www.openstreetmap.org/edit#map=20/38.8787/-6.9554',
    ])
  })
})

describe('place labels', () => {
  it('say what the marker is for moves and separate terraces', () => {
    const label = (kind: 'move' | 'seating') =>
      links({ kind, name: 'Bar', osm: 'node/5', ...place })[2]?.label
    expect(label('move')).toBe('Ver dónde debería estar')
    expect(label('seating')).toBe('Ver dónde están las mesas')
    expect(
      links({ kind: 'missing', name: 'Bar', ...place }).map((l) => l.label),
    ).toEqual(['Ver dónde está', 'Añadirlo en OSM'])
  })
})

describe('detail', () => {
  it('says how far a node is, or what OSM says now', () => {
    expect(detail({ kind: 'move', name: 'B', distance_m: 58, ...place })).toBe(
      'El punto de OSM está a 58 m de donde debería.',
    )
    expect(
      detail({ kind: 'no_terrace', name: 'B', osm_value: 'yes', ...place }),
    ).toBe('OSM dice ahora outdoor_seating=yes.')
    expect(detail({ kind: 'terrace', name: 'B', ...place })).toBeNull()
  })
})

describe('loadOsmDiff', () => {
  it('validates the file', async () => {
    const data = { version: 1, checked: '2026-12-31', items: [] }
    const fetcher = (() =>
      Promise.resolve(Response.json(data))) as unknown as typeof fetch
    await expect(loadOsmDiff(fetcher)).resolves.toEqual(data)
  })

  it('refuses an element id it cannot link to', () => {
    const bad = {
      version: 1,
      checked: '2026-12-31',
      items: [{ kind: 'terrace', name: 'B', osm: 'relation/1', ...place }],
    }
    expect(osmDiffSchema.safeParse(bad).success).toBe(false)
  })
})
