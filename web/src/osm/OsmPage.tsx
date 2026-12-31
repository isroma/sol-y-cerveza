import { useEffect, useState } from 'react'
import {
  detail,
  KINDS,
  links,
  loadOsmDiff,
  type OsmDiff,
  type OsmItem,
} from './osmData.ts'

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: OsmDiff }

const DATE = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' })

function formatDate(iso: string): string {
  const date = new Date(`${iso}T12:00:00`)
  return Number.isNaN(date.getTime()) ? iso : DATE.format(date)
}

/** /osm/: where the owner's approved venue data differs from OSM (ADR-0019). */
export function OsmPage({
  load = loadOsmDiff,
}: {
  load?: () => Promise<OsmDiff>
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  useEffect(() => {
    load()
      .then((data) => setState({ status: 'ready', data }))
      .catch(() => setState({ status: 'error' }))
  }, [load])

  return (
    <main>
      <a className="back" href="../">
        ← Volver al mapa
      </a>
      <header>
        <img src="../favicon.svg?v=2" alt="" />
        <h1>Para quien mapea en OpenStreetMap</h1>
      </header>
      <p className="summary">
        Sol y Cerveza revisa uno a uno los bares y terrazas de Badajoz. Aquí
        están los cambios que hemos aprobado y que OpenStreetMap aún no tiene.
        Si mapeas, puedes usarlos: <strong>compruébalos siempre</strong> en
        persona o con la ortofoto antes de editar. Nada de esto se sube solo a
        OSM.
      </p>
      <HowTo />
      <Body state={state} />
      <ForTools />
      <p className="updated">
        Solo incluye locales de OSM y los que hemos añadido nosotros; los que
        solo conocemos por otras fuentes no aparecen, porque sus licencias no
        permiten copiarlos a OSM. Datos de OSM: © OpenStreetMap contributors. El
        código está en{' '}
        <a href="https://github.com/isroma/sol-y-cerveza">GitHub</a>.
      </p>
    </main>
  )
}

function Body({ state }: { state: State }) {
  if (state.status === 'loading') return <p className="note">Cargando…</p>
  if (state.status === 'error')
    return <p className="note">No se ha podido cargar la lista.</p>
  const { data } = state
  return (
    <>
      <p className="note">
        {data.items.length} cambios · comparado con OSM el{' '}
        {formatDate(data.checked)}
      </p>
      {KINDS.map(({ kind, title, todo }) => {
        const items = data.items.filter((entry) => entry.kind === kind)
        if (items.length === 0) return null
        return (
          <section key={kind} aria-labelledby={`osm-${kind}`}>
            <h2 id={`osm-${kind}`}>
              {title} <span className="count">{items.length}</span>
            </h2>
            <p className="todo">{todo}</p>
            <ul className="items">
              {items.map((entry) => (
                <Item
                  key={`${entry.osm ?? ''}-${entry.lat}-${entry.lon}`}
                  entry={entry}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

function Item({ entry }: { entry: OsmItem }) {
  const extra = detail(entry)
  return (
    <li>
      <strong>{entry.name}</strong>
      {extra && <span className="detail">{extra}</span>}
      <span className="links">
        {links(entry).map((link) => (
          <a key={link.label} href={link.href} rel="noopener" target="_blank">
            {link.label}
          </a>
        ))}
        <span className="reviewed">
          Revisado el {formatDate(entry.reviewed)}
        </span>
      </span>
    </li>
  )
}

/** Steps for someone new to OSM. */
function HowTo() {
  return (
    <>
      <h2>Cómo ayudar</h2>
      <ol className="steps">
        <li>
          Elige un cambio de la lista. <strong>Ver en el mapa</strong> te enseña
          el sitio.
        </li>
        <li>
          Compruébalo: pásate por allí o míralo en la ortofoto del PNOA, que el
          editor de OSM ofrece como fondo.
        </li>
        <li>
          Pulsa <strong>Editar en OSM</strong>. Necesitas una{' '}
          <a href="https://www.openstreetmap.org/user/new">
            cuenta de OpenStreetMap
          </a>
          , gratuita. Haz el cambio, guárdalo y descríbelo en una frase.
        </li>
        <li>
          Si no estás seguro, deja una nota en el mapa de OSM para que lo mire
          alguien de la zona.
        </li>
      </ol>
      <p className="note">
        La lista se actualiza cuando aprobamos cambios nuevos: lo que ya esté en
        OSM desaparece entonces.
      </p>
    </>
  )
}

/** The same list as JSON, for scripts and AI agents, and the rule for automated edits. */
function ForTools() {
  return (
    <>
      <h2>Para herramientas y agentes</h2>
      <p>
        La misma lista está en{' '}
        <a href="../data/osm.json">
          <code>osm.json</code>
        </a>{' '}
        (
        <a href="https://github.com/isroma/sol-y-cerveza/blob/main/docs/data-contract.md#osmjson">
          formato
        </a>
        ), para leerla con un script o un agente de IA. Las ediciones
        automáticas en OSM, también las de un agente, tienen que seguir antes el{' '}
        <a href="https://wiki.openstreetmap.org/wiki/Automated_Edits_code_of_conduct">
          código de conducta de ediciones automatizadas
        </a>
        : un agente puede ayudarte a revisar la lista, pero cada edición la
        comprueba y la guarda una persona.
      </p>
    </>
  )
}
