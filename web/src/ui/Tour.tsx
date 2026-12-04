import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { placeCard, type Area } from './tourSteps.ts'
import '../styles/tour.css'

export type TourStep = {
  title: string
  text: string
  /** What the step spotlights, looked up as the step shows; null: none. */
  target: () => Element | null
  /** Undoes what `target` changed on the page, as the step ends. */
  leave?: () => void
  /** A round spotlight (a badge) rather than a rounded box. */
  round?: boolean
}

/** How long a target takes to settle (a badge growing, pins.css). */
const SETTLE_MS = 380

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

/**
 * The first visit's guided tour (issue #547): the page dims, one element at
 * a time is spotlit, and a card beside it says what it does, with Siguiente
 * and Saltar. Escape skips. Nothing behind it takes taps meanwhile.
 */
export function Tour({
  steps,
  onClose,
}: {
  steps: readonly TourStep[]
  onClose: () => void
}) {
  const [index, setIndex] = useState(0)
  const [target, setTarget] = useState<Area | null>(null)
  const [cardSize, setCardSize] = useState({ width: 300, height: 170 })
  const cardRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const step = steps[index]
  const last = index === steps.length - 1

  useLayoutEffect(() => {
    if (!step) return
    const measure = () => {
      setTarget(areaOf(step.target()))
      const card = cardRef.current
      if (card)
        setCardSize({ width: card.offsetWidth, height: card.offsetHeight })
    }
    measure()
    // Measured again once the target has settled (the badge grows).
    const settle = window.setTimeout(measure, SETTLE_MS)
    window.addEventListener('resize', measure)
    return () => {
      clearTimeout(settle)
      window.removeEventListener('resize', measure)
      step.leave?.()
    }
  }, [step])

  useEffect(() => nextRef.current?.focus(), [index])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!step) return null
  const place = placeCard(
    target,
    { width: window.innerWidth, height: window.innerHeight },
    cardSize,
  )
  return (
    <div
      className="tour"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      aria-describedby="tour-text"
    >
      <div
        className={
          !target
            ? 'tour-hole is-empty'
            : step.round
              ? 'tour-hole is-round'
              : 'tour-hole'
        }
        aria-hidden="true"
        style={
          target
            ? {
                left: target.left,
                top: target.top,
                width: target.right - target.left,
                height: target.bottom - target.top,
              }
            : undefined
        }
      />
      <div
        ref={cardRef}
        className="tour-card"
        style={{ left: place.left, top: place.top, bottom: place.bottom }}
      >
        <p className="tour-count">
          {index + 1} de {steps.length}
        </p>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-text">{step.text}</p>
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
