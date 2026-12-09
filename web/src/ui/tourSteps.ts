/** A badge on screen, for the tour's "Toca un bar" step. */
export type BadgeCandidate = { x: number; y: number; sunny: boolean }
export type Area = { left: number; top: number; right: number; bottom: number }

/** Room kept clear at the map's edges, so the spotlight fits (px). */
const MARGIN = 56

/**
 * Which badge the tour points at: a sunny one nearest the map's centre, else
 * the nearest of any. -1 when none is well inside the map.
 */
export function pickBadge(
  candidates: readonly BadgeCandidate[],
  area: Area,
): number {
  const cx = (area.left + area.right) / 2
  const cy = (area.top + area.bottom) / 2
  const inside = (c: BadgeCandidate) =>
    c.x >= area.left + MARGIN &&
    c.x <= area.right - MARGIN &&
    c.y >= area.top + MARGIN * 2 &&
    c.y <= area.bottom - MARGIN
  const indexed = candidates
    .map((c, i) => ({ c, i }))
    .filter((e) => inside(e.c))
  const sunny = indexed.filter((e) => e.c.sunny)
  const pool = sunny.length > 0 ? sunny : indexed
  let best = -1
  let bestDistance = Infinity
  for (const { c, i } of pool) {
    const d = Math.hypot(c.x - cx, c.y - cy)
    if (d < bestDistance) {
      best = i
      bestDistance = d
    }
  }
  return best
}

export type CardPlace = { left: number; top: number }

type Size = { width: number; height: number }

/** Room between the card and its target, and from the screen's edge (px). */
const GAP = 14
const EDGE = 16

/**
 * Where the step's card goes: under the spotlit target when it fits, else
 * above it, centred on it and kept on screen; centred on screen with no
 * target. Always as `top`, so the card can glide between steps (Tour.tsx).
 */
export function placeCard({
  target,
  viewport,
  card,
}: {
  target: Area | null
  viewport: Size
  card: Size
}): CardPlace {
  const clampLeft = (left: number) =>
    Math.min(viewport.width - card.width - EDGE, Math.max(EDGE, left))
  if (target === null)
    return {
      left: clampLeft((viewport.width - card.width) / 2),
      top: Math.max(EDGE, (viewport.height - card.height) / 2),
    }
  const left = clampLeft((target.left + target.right) / 2 - card.width / 2)
  if (target.bottom + GAP + card.height <= viewport.height - EDGE)
    return { left, top: target.bottom + GAP }
  return { left, top: Math.max(EDGE, target.top - GAP - card.height) }
}
