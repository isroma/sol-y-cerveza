import { STEP_MINUTES, type SunState } from '../sun/sunState.ts'
import { BLOCK_MINUTES, SLIDER_END, SLIDER_START } from '../ui/TimeSlider.tsx'

export type HourState = 'sun' | 'part' | 'visitors' | 'shade' | 'night'

/**
 * Each block of the time bar (BLOCK_MINUTES, 08:00–22:00) by its sun: night
 * when it is mostly night (like the time bar's blocks); sun when the terrace
 * has sun for at least three quarters of it, part sun for less, shade for
 * none; sun mostly from visitors' unconfirmed reports is "visitors".
 */
export function hourStates(
  timeline: readonly SunState[],
  approximate: readonly boolean[] | null,
): HourState[] {
  const out: HourState[] = []
  for (let hour = SLIDER_START; hour < SLIDER_END; hour += BLOCK_MINUTES) {
    let steps = 0
    let night = 0
    let sun = 0
    let visitors = 0
    for (let m = hour; m < hour + BLOCK_MINUTES; m += STEP_MINUTES) {
      const step = m / STEP_MINUTES
      steps++
      if (timeline[step] === 'night') night++
      else if (timeline[step] === 'sun') {
        sun++
        if (approximate?.[step]) visitors++
      }
    }
    out.push(
      night * 2 > steps
        ? 'night'
        : sun === 0
          ? 'shade'
          : visitors * 2 > sun
            ? 'visitors'
            : sun * 4 >= steps * 3
              ? 'sun'
              : 'part',
    )
  }
  return out
}
