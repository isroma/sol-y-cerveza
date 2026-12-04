/** A badge on screen, for the first visit's "Toca un bar" hint. */
export type HintCandidate = { id: string; x: number; y: number; sunny: boolean }

/** Room kept clear at the map's edges, so the hint's label fits (px). */
const MARGIN = 56

/**
 * Which badge the "Toca un bar" hint goes on: the one it is on while still
 * in view, else a sunny one nearest the map's centre (any badge where none
 * is sunny). Null when no badge is in view.
 */
export function hintPin(
  candidates: readonly HintCandidate[],
  width: number,
  height: number,
  current: string | null,
): string | null {
  const inView = candidates.filter(
    (c) =>
      c.x >= MARGIN &&
      c.x <= width - MARGIN &&
      c.y >= MARGIN * 2 &&
      c.y <= height - MARGIN,
  )
  if (current !== null && inView.some((c) => c.id === current)) return current
  const sunny = inView.filter((c) => c.sunny)
  const pool = sunny.length > 0 ? sunny : inView
  const distance = (c: HintCandidate) =>
    Math.hypot(c.x - width / 2, c.y - height / 2)
  let best: HintCandidate | null = null
  for (const c of pool)
    if (best === null || distance(c) < distance(best)) best = c
  return best?.id ?? null
}
