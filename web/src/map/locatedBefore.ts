/**
 * What this device remembers about locating the visitor (#610, #615): a
 * fix arrived (`located`), location was refused (`refused`), or it was
 * never asked (`new`). The map asks as it opens unless the visitor refused
 * (useLocate, opensOnUser); the locate button always asks again. It holds
 * no identifier or position and is never sent (README, Privacy). Storage
 * that is off or throws counts as `refused`, so a private window isn't
 * asked on every load.
 */
const KEY = 'solycerveza.located'

export type LocationHistory = 'located' | 'refused' | 'new'

type Store = Pick<Storage, 'getItem' | 'setItem'> | null

const HISTORY: Record<string, LocationHistory> = {
  '1': 'located',
  '0': 'refused',
}

export function locationHistory(storage: Store): LocationHistory {
  try {
    if (storage === null) return 'refused'
    const value = storage.getItem(KEY)
    return value === null ? 'new' : (HISTORY[value] ?? 'new')
  } catch {
    return 'refused'
  }
}

export function rememberLocated(storage: Store, located: boolean): void {
  try {
    storage?.setItem(KEY, located ? '1' : '0')
  } catch {
    // Private mode or storage off: nothing to remember.
  }
}
