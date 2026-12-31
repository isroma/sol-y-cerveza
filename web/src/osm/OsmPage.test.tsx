import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { OsmPage } from './OsmPage.tsx'
import type { OsmDiff } from './osmData.ts'

const data: OsmDiff = {
  version: 1,
  checked: '2026-12-31',
  items: [
    {
      kind: 'terrace',
      name: '100 Montaditos',
      osm: 'node/5',
      lat: 38.87,
      lon: -6.95,
      reviewed: '2026-11-23',
    },
    {
      kind: 'missing',
      name: 'Brasería El Tato',
      lat: 38.86,
      lon: -6.98,
      reviewed: '2026-11-27',
    },
  ],
}

describe('OsmPage', () => {
  it('lists each kind with what to do and its links', async () => {
    render(<OsmPage load={() => Promise.resolve(data)} />)
    expect(
      await screen.findByRole('heading', { name: /Tiene terraza/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Falta en OSM/ })).toBeVisible()
    expect(screen.queryByRole('heading', { name: /Sin terraza/ })).toBeNull()
    expect(
      screen.getByText(
        /2 cambios · comparado con OSM el 31 de diciembre de 2026/,
      ),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Editar en OSM' })).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/edit?node=5',
    )
  })

  it('points tools and agents to the same list', async () => {
    render(<OsmPage load={() => Promise.resolve(data)} />)
    await screen.findByRole('heading', { name: /Tiene terraza/ })
    expect(screen.getByRole('link', { name: 'osm.json' })).toHaveAttribute(
      'href',
      '../data/osm.json',
    )
  })

  it('says when the list cannot load', async () => {
    render(<OsmPage load={() => Promise.reject(new Error('down'))} />)
    expect(
      await screen.findByText('No se ha podido cargar la lista.'),
    ).toBeVisible()
  })
})
