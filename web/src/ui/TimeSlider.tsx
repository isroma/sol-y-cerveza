import { STEP_MINUTES } from '../sun/sunState.ts'
import { formatClock } from '../time/madrid.ts'
import { nowMarker } from './nowMarker.ts'

/** Terrace hours shown on the slider. */
export const SLIDER_START = 8 * 60
export const SLIDER_END = 22 * 60
const TICKS = [8, 10, 12, 14, 16, 18, 20, 22].map((h) => h * 60)
/** How long each block of the bar (and the card's day strip) spans. */
export const BLOCK_MINUTES = 120
/** The start of each block on the bar. */
const HOURS = Array.from(
  { length: (SLIDER_END - SLIDER_START) / BLOCK_MINUTES },
  (_, i) => SLIDER_START + i * BLOCK_MINUTES,
)

type Props = {
  minutes: number
  onChange: (minutes: number) => void
  onNow: () => void
  /** The current time, marked on the bar once the thumb is dragged away. */
  now: number
  sunrise: number | null
  sunset: number | null
}

const inRange = (m: number | null): m is number =>
  m !== null && m >= SLIDER_START && m <= SLIDER_END
const percentOf = (m: number) =>
  ((m - SLIDER_START) / (SLIDER_END - SLIDER_START)) * 100

export function TimeSlider({
  minutes,
  onChange,
  onNow,
  now,
  sunrise,
  sunset,
}: Props) {
  const clamped = Math.min(SLIDER_END, Math.max(SLIDER_START, minutes))
  const marker = inRange(now) ? nowMarker(now, minutes) : 'none'
  const at = (m: number) => ({ left: `${percentOf(m)}%` })
  // A block is night when under half of it has daylight.
  const nightBlock = (hour: number) =>
    Math.min(hour + BLOCK_MINUTES, sunset ?? hour + BLOCK_MINUTES) -
      Math.max(hour, sunrise ?? hour) <
    BLOCK_MINUTES / 2
  return (
    <section className="time" aria-label="Hora">
      <div className="time-header">
        <output className="time-value" aria-live="polite">
          {formatClock(minutes)}
        </output>
      </div>
      <p className="visually-hidden">
        {[
          sunrise !== null && `Amanecer a las ${formatClock(sunrise)}`,
          sunset !== null && `atardecer a las ${formatClock(sunset)}`,
        ]
          .filter(Boolean)
          .join(', ')}
      </p>
      <div className="time-track">
        {/* The bar in two-hour blocks: night outside daylight, yellow up
            to the chosen time, grey after it. The range input lies over it,
            its own track clear, so dragging and keys work as before. */}
        <div className="time-blocks" aria-hidden="true">
          {HOURS.map((hour) => (
            <span
              key={hour}
              className={
                nightBlock(hour)
                  ? 'time-block is-night'
                  : hour < clamped
                    ? 'time-block is-past'
                    : 'time-block'
              }
            />
          ))}
        </div>
        <input
          type="range"
          className="time-slider"
          aria-label="Hora del día"
          aria-valuetext={formatClock(minutes)}
          min={SLIDER_START}
          max={SLIDER_END}
          step={STEP_MINUTES}
          value={clamped}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        {marker !== 'none' && (
          <div className="time-now-layer">
            {/* "Ahora" over the current minute: tap it to come back to now. */}
            <button
              type="button"
              className="time-now"
              style={at(now)}
              aria-label={`Volver a ahora (${formatClock(now)})`}
              title={`Volver a ahora · ${formatClock(now)}`}
              onClick={onNow}
            >
              {marker === 'label' && (
                <span className="time-now-bubble" aria-hidden="true">
                  Ahora
                </span>
              )}
              <span className="time-now-caret" />
            </button>
          </div>
        )}
      </div>
      {/* The hour labels, centred on their values. */}
      <div className="time-ticks" aria-hidden="true">
        {TICKS.map((tick) => (
          <span key={tick} className="time-tick" style={at(tick)}>
            {formatClock(tick)}
          </span>
        ))}
      </div>
    </section>
  )
}
