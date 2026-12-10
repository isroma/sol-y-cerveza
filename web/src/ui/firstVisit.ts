/**
 * The first visit's guided tour (issue #547, Tour.tsx). A first visit is one
 * whose browser has no `tourSeen` flag; the flag is written as the tour
 * opens, so it shows on one visit only. It holds no identifier
 * (privacidad.html). Storage that throws or is off: no tour.
 */
const KEY = 'solycerveza.tourSeen'

export function isFirstVisit(
  storage: Pick<Storage, 'getItem'> | null,
): boolean {
  try {
    return storage !== null && storage.getItem(KEY) === null
  } catch {
    return false
  }
}

export function markTourSeen(storage: Pick<Storage, 'setItem'> | null): void {
  try {
    storage?.setItem(KEY, '1')
  } catch {
    // Private mode or storage off: the tour may show again, which is fine.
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
