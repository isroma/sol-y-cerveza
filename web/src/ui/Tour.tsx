import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { placeCard, type Area } from './tourSteps.ts'
import '../styles/tour.css'

export type TourStep = {
  title: string
  text: string
  /** Prepares the page as the step starts (grows a badge, opens a card). */
  enter?: () => void
  /**
   * What the step spotlights, looked up on every frame while the step shows,
   * so the spotlight follows it as the map moves; null: none (yet).
   */
  target: () => Element | null
  /** Undoes what `enter` changed on the page, as the step ends. */
  leave?: () => void
  /** A round spotlight (a badge) rather than a rounded box. */
  round?: boolean
}

/** How long a step waits for its target to show (a card opening). */
const GIVE_UP_MS = 1000

/** Room round the spotlit element (px). */
const PAD = 8

const areaOf = (el: Element | null): Area | null => {
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width === 0 && r.height === 0) return null
  return {
    left: r.left - PAD,
    top: r.top - PAD,
    right: r.right + PAD,
    bottom: r.bottom + PAD,
  }
}

/** Whether two areas differ by more than half a pixel anywhere. */
const moved = (a: Area | null, b: Area | null): boolean =>
  a === null || b === null
    ? a !== b
    : Math.max(
        Math.abs(a.left - b.left),
        Math.abs(a.top - b.top),
        Math.abs(a.right - b.right),
        Math.abs(a.bottom - b.bottom),
      ) > 0.5

/**
 * The step's spotlit area, followed frame by frame (a badge growing, the map
 * panning to an opened card). Until the target first shows, the spotlight
 * stays where it was, so it moves once, not via the screen's middle; with
 * no target by GIVE_UP_MS, it closes and the page is dimmed all over.
 */
function useTrackedArea(step: TourStep | undefined): Area | null {
  const [area, setArea] = useState<Area | null>(null)
  useLayoutEffect(() => {
    if (!step) return
    step.enter?.()
    let found = false
    let frame = 0
    const track = () => {
      const next = areaOf(step.target())
      found ||= next !== null
      if (found) setArea((last) => (moved(last, next) ? next : last))
      frame = requestAnimationFrame(track)
    }
    track()
    const giveUp = window.setTimeout(() => {
      if (!found) setArea(null)
    }, GIVE_UP_MS)
    return () => {
      clearTimeout(giveUp)
      cancelAnimationFrame(frame)
      step.leave?.()
    }
  }, [step])
  return area
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
}

function holeClass(target: Area | null, round: boolean | undefined): string {
  if (!target) return 'tour-hole is-empty'
  return round ? 'tour-hole is-round' : 'tour-hole'
}

function holeStyle(target: Area | null) {
  if (!target) return undefined
  return {
    left: target.left,
    top: target.top,
    width: target.right - target.left,
    height: target.bottom - target.top,
  }
}

type Props = { steps: readonly TourStep[]; onClose: () => void }

/**
 * The first visit's guided tour (issue #547): the page dims, one element at
 * a time is spotlit, and a card beside it says what it does, with Siguiente
 * and Saltar. Between steps the spotlight and the card glide to their new
 * places and the card's text crossfades (tour.css). Escape skips. Nothing
 * behind it takes taps meanwhile.
 */
export function Tour({ steps, onClose }: Props) {
  const [index, setIndex] = useState(0)
  const [cardSize, setCardSize] = useState({ width: 300, height: 170 })
  const cardRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const step = steps[index]
  const target = useTrackedArea(step)
  const last = index === steps.length - 1

  // The card's size, for placing it: it changes with each step's text.
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card) return
    const measure = () =>
      setCardSize({ width: card.offsetWidth, height: card.offsetHeight })
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [index])

  useEffect(() => nextRef.current?.focus(), [index])
  useEscape(onClose)

  if (!step) return null
  const place = placeCard({
    target,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    card: cardSize,
  })
  return (
    <div
      className="tour"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      aria-describedby="tour-text"
    >
      <div
        className={holeClass(target, step.round)}
        aria-hidden="true"
        style={holeStyle(target)}
      />
      <div ref={cardRef} className="tour-card" style={place}>
        {/* Keyed by step: the new text fades in (tour.css). */}
        <div key={index} className="tour-step">
          <p className="tour-count">
            {index + 1} de {steps.length}
          </p>
          <h2 id="tour-title">{step.title}</h2>
          <p id="tour-text">{step.text}</p>
        </div>
        <div className="tour-actions">
          {!last && (
            <button type="button" className="tour-skip" onClick={onClose}>
              Saltar
            </button>
          )}
          <button
            ref={nextRef}
            type="button"
            className="tour-next"
            onClick={() => (last ? onClose() : setIndex(index + 1))}
          >
            {last ? '¡A por la caña!' : 'Siguiente'}
          </button>
        </div>
      </div>
    </div>
  )
}
