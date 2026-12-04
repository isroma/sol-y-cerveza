import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { SunState } from '../sun/sunState.ts'
import { SunDay } from './SunDay.tsx'

// Night until 08:30 and from 18:00; sun 10:00–14:00; shade otherwise.
const timeline: SunState[] = Array.from({ length: 288 }, (_, i) =>
  i < 102 || i >= 216 ? 'night' : i >= 120 && i < 168 ? 'sun' : 'shade',
)

/** Each two-hour block's state, 08:00 to 22:00. */
const parts = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.sun-day-part')].map((el) =>
    el.className.replace('sun-day-part is-', ''),
  )
const hours = (...runs: [string, number][]) =>
  runs.flatMap(([state, n]) => Array<string>(n).fill(state))

describe('SunDay', () => {
  it('draws the day from 08:00 to 22:00 in two-hour blocks', () => {
    const { container } = render(<SunDay timeline={timeline} minutes={720} />)
    // 08 half night (shade), 09 shade, 10–13 sun, 14–17 shade, 18–21 night.
    // 08–10 mostly day (shade), 10–14 sun, 14–18 shade, 18–22 night.
    expect(parts(container)).toEqual(
      hours(['shade', 1], ['sun', 2], ['shade', 2], ['night', 2]),
    )
    expect(screen.getByText('08:00')).toBeInTheDocument()
    expect(screen.getByText('22:00')).toBeInTheDocument()
  })

  it('puts the dot at the chosen time, and moves it with the time', () => {
    const { container, rerender } = render(
      <SunDay timeline={timeline} minutes={8 * 60} />,
    )
    const line = () =>
      container.querySelector<HTMLElement>('.sun-day-now')?.style.left
    expect(line()).toBe('0%')
    rerender(<SunDay timeline={timeline} minutes={15 * 60} />)
    expect(line()).toBe('50%')
  })

  it('shows in shade too, and names the sun spells for screen readers', () => {
    render(<SunDay timeline={timeline} minutes={16 * 60} />)
    expect(
      screen.getByRole('img', { name: 'Sol hoy: de 10:00 a 14:00' }),
    ).toBeInTheDocument()
  })

  it('says when there is no sun all day', () => {
    render(<SunDay timeline={timeline.map(() => 'shade')} minutes={12 * 60} />)
    expect(screen.getByRole('img', { name: 'Sin sol hoy' })).toBeInTheDocument()
  })

  it('marks a block of sun only visitors saw, and says so', () => {
    // The visitors saw the last two hours of the sun spell, 12:00–14:00.
    const approximate = timeline.map((_, i) => i >= 144 && i < 168)
    const { container } = render(
      <SunDay timeline={timeline} approximate={approximate} minutes={720} />,
    )
    expect(parts(container)).toEqual(
      hours(
        ['shade', 1],
        ['sun', 1],
        ['visitors', 1],
        ['shade', 2],
        ['night', 2],
      ),
    )
    expect(
      screen.getByRole('img', {
        name: 'Sol hoy: de 10:00 a 14:00 (según los visitantes)',
      }),
    ).toBeInTheDocument()
  })
})
