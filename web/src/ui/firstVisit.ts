/**
 * First-visit hints (issue #545): "Desliza la hora" on the time bar until the
 * time moves, then "Toca un bar" on one badge until a card opens. A first
 * visit is one whose browser has no `hintsSeen` flag; the flag is written
 * as soon as the hints show, so they show on one visit only. It holds no
 * identifier (README, Privacy). Storage that throws or is off: no hints.
 */
export type Hint = 'time' | 'tap' | null

const KEY = 'solycerveza.hintsSeen'

export function isFirstVisit(
  storage: Pick<Storage, 'getItem'> | null,
): boolean {
  try {
    return storage !== null && storage.getItem(KEY) === null
  } catch {
    return false
  }
}

export function markHintsSeen(storage: Pick<Storage, 'setItem'> | null): void {
  try {
    storage?.setItem(KEY, '1')
  } catch {
    // Private mode or storage off: the hints may show again, which is fine.
  }
}

/** The browser's localStorage, or null where reading it throws. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** The hint after the visitor moved the time. */
export const afterTime = (hint: Hint): Hint => (hint === 'time' ? 'tap' : hint)
