import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { nowMarker } from './nowMarker.ts'
import { TimeSlider } from './TimeSlider.tsx'

describe('nowMarker', () => {
  it('hides near the thumb, then shows the dot, then the label', () => {
    expect(nowMarker(840, 840)).toBe('none')
    expect(nowMarker(840, 855)).toBe('none')
    expect(nowMarker(840, 860)).toBe('dot')
    expect(nowMarker(840, 810)).toBe('dot')
    expect(nowMarker(840, 875)).toBe('label')
  })
})

describe('TimeSlider', () => {
  const slider = (minutes: number) =>
    render(
      <TimeSlider
        minutes={minutes}
        now={840}
        onChange={() => {}}
        onNow={() => {}}
        sunrise={480}
        sunset={1080}
      />,
    )

  it('keeps the dot tappable without the label 20 min away', () => {
    const { container } = slider(860)
    expect(
      screen.getByRole('button', { name: /Volver a ahora/ }),
    ).toBeInTheDocument()
    expect(container.querySelector('.time-now-bubble')).toBeNull()
  })

  it('shows Ahora an hour away', () => {
    const { container } = slider(900)
    expect(container.querySelector('.time-now-bubble')).toHaveTextContent(
      'Ahora',
    )
  })
})

describe('the bar in two-hour blocks', () => {
  it('marks night blocks, and fills the daylight blocks up to the chosen time', () => {
    const { container } = render(
      <TimeSlider
        minutes={12 * 60 + 30}
        now={840}
        onChange={() => {}}
        onNow={() => {}}
        sunrise={9 * 60}
        sunset={18 * 60}
      />,
    )
    const blocks = [...container.querySelectorAll('.time-block')]
    expect(blocks).toHaveLength(7)
    const kind = (b: Element) =>
      b.classList.contains('is-night')
        ? 'n'
        : b.classList.contains('is-past')
          ? 'p'
          : '-'
    // 08–14 filled (half of 08–10 is daylight; 12–14 has started), 14–18 to
    // come, 18–22 night.
    expect(blocks.map(kind).join('')).toBe('ppp--nn')
  })

  it('counts a block with under half of it in daylight as night', () => {
    const { container } = render(
      <TimeSlider
        minutes={12 * 60}
        now={840}
        onChange={() => {}}
        onNow={() => {}}
        sunrise={9 * 60 + 5}
        sunset={18 * 60 + 5}
      />,
    )
    const blocks = [...container.querySelectorAll('.time-block')]
    expect(blocks[0]).toHaveClass('is-night')
    expect(blocks[5]).toHaveClass('is-night')
    expect(blocks[1]).not.toHaveClass('is-night')
  })
})
