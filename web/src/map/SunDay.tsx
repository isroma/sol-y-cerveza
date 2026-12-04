import type { ReactNode } from 'react'
import { STEP_MINUTES, type SunState } from '../sun/sunState.ts'
import { sunRuns } from '../sun/venueStatus.ts'
import { hourStates } from './sunHours.ts'
import { formatClock } from '../time/madrid.ts'
import { SLIDER_END, SLIDER_START } from '../ui/TimeSlider.tsx'

type Props = {
  /** The venue's sun/shade per step of the day. */
  timeline: readonly SunState[]
  /** Per step: sun only thanks to visitors' unconfirmed reports (null: none). */
  approximate?: readonly boolean[] | null
  /** The chosen minute of the day. */
  minutes: number
  /** Sits centred between the start and end times. */
  middle?: ReactNode
}

const percent = (minute: number) =>
  ((minute - SLIDER_START) / (SLIDER_END - SLIDER_START)) * 100

/**
 * The venue's day at a glance, over the time bar's hours (08:00–22:00), in
 * two-hour blocks coloured by their sun (hourStates), with a dot at the
 * chosen time that moves with it. Not a control.
 */
export function SunDay({
  timeline,
  approximate = null,
  minutes,
  middle,
}: Props) {
  const spells = sunRuns(timeline)
    .map(([from, to]) => [
      Math.max(from, SLIDER_START),
      Math.min(to, SLIDER_END),
    ])
    .filter(([from = 0, to = 0]) => from < to)
  // A spell with any visitor-only sun says so.
  const byVisitors = (from: number, to: number) =>
    approximate !== null &&
    approximate
      .slice(from / STEP_MINUTES, to / STEP_MINUTES)
      .some((step) => step)
  const label = spells.length
    ? `Sol hoy: ${spells
        .map(
          ([from = 0, to = 0]) =>
            `de ${formatClock(from)} a ${formatClock(to)}${byVisitors(from, to) ? ' (según los visitantes)' : ''}`,
        )
        .join(', ')}`
    : 'Sin sol hoy'
  const at = Math.min(SLIDER_END, Math.max(SLIDER_START, minutes))
  return (
    <div className="sun-day">
      <div className="sun-day-track" role="img" aria-label={label}>
        <div className="sun-day-strip">
          {hourStates(timeline, approximate).map((state, i) => (
            <span key={i} className={`sun-day-part is-${state}`} />
          ))}
        </div>
        <span className="sun-day-now" style={{ left: `${percent(at)}%` }} />
      </div>
      <div className="sun-day-ticks">
        <span>{formatClock(SLIDER_START)}</span>
        {middle}
        <span>{formatClock(SLIDER_END)}</span>
      </div>
    </div>
  )
}
