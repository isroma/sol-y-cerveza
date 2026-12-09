import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { browserStorage, isFirstVisit, markTourSeen } from './firstVisit.ts'
import type { TourStep } from './Tour.tsx'
import { pickBadge } from './tourSteps.ts'

/** The class that grows the tour's badge (pins.css). */
const TOUR_BADGE = 'pin-marker--tour'

/**
 * The first visit's guided tour (Tour.tsx): shown once the map is up, never
 * over a shared venue's card (that visitor gets it next time).
 */
export function useFirstVisitTour(ready: boolean, linkedVenue: string | null) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!ready || linkedVenue !== null) return
    const storage = browserStorage()
    if (!isFirstVisit(storage)) return
    // A moment for the badges to come up.
    const timer = window.setTimeout(() => {
      markTourSeen(storage)
      setOpen(true)
    }, 1200)
    return () => clearTimeout(timer)
  }, [ready, linkedVenue])
  const close = useCallback(() => setOpen(false), [])
  return { open, close }
}

/** The badge to point at: a sunny one near the map's centre (pickBadge). */
function chooseBadge(): HTMLElement | null {
  const area = document.querySelector('.map-area')?.getBoundingClientRect()
  if (!area) return null
  const badges = [...document.querySelectorAll<HTMLElement>('.pin-marker')]
  const at = pickBadge(
    badges.map((el) => {
      const r = el.getBoundingClientRect()
      return {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        sunny: el.querySelector('.pin--sun') !== null,
      }
    }),
    area,
  )
  return badges[at] ?? null
}

type Options = {
  phone: boolean
  /** Visitors can send changes (VITE_PRICES_API): the last two steps. */
  canSend: boolean
  /** Opens a venue's card (or closes it with null), without counting it. */
  openVenue: (id: string | null) => void
}

/**
 * The tour's steps (#547, four since #618): the time bar; a bar on the map;
 * that bar's card opened at «Sugerir un cambio»; and adding a missing bar.
 */
export function useTourSteps({
  phone,
  canSend,
  openVenue,
}: Options): TourStep[] {
  // The bar step 2 points at, whose card step 3 opens.
  const venueRef = useRef<string | null>(null)
  return useMemo(() => {
    const steps: TourStep[] = [
      {
        title: '¿A qué hora te apetece?',
        text: 'Arrastra la barra y te enseñamos qué terrazas pillan sol a esa hora.',
        target: () =>
          document.querySelector('.time-slider')?.closest('.time') ?? null,
      },
      {
        title: 'Elige tu terraza',
        text: 'Toca cualquier bar y te contamos cuánto sol le queda y a cuánto está la caña. Los amarillos tienen sol ahora mismo.',
        enter: () => {
          const badge = chooseBadge()
          venueRef.current = badge?.dataset['venueId'] ?? null
          // The chosen badge grows (pins.css) and the spotlight follows it.
          badge?.classList.add(TOUR_BADGE)
        },
        target: () => document.querySelector(`.${TOUR_BADGE} .pin`),
        round: true,
        leave: () =>
          document
            .querySelectorAll(`.${TOUR_BADGE}`)
            .forEach((el) => el.classList.remove(TOUR_BADGE)),
      },
    ]
    if (!canSend) return steps
    return [
      ...steps,
      {
        title: '¿Algo no cuadra?',
        text: '¿Otro precio, un bar que ya cerró o la terraza en otro sitio? Avísanos con «Sugerir un cambio» en su ficha.',
        enter: () => openVenue(venueRef.current),
        target: () => document.querySelector('.pin-card .card-suggest'),
        leave: () => openVenue(null),
      },
      {
        title: '¿Falta tu bar?',
        text: phone
          ? 'Añádelo desde el menú, con «Añadir bar».'
          : 'Añádelo aquí, con «Añadir bar».',
        target: () =>
          document.querySelector(
            phone ? '.menu-button' : '[aria-label="Añadir un bar que falta"]',
          ),
      },
    ]
  }, [phone, canSend, openVenue])
}
