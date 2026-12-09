/**
 * Whether this device has located the visitor before (#610): set when a fix
 * arrives, cleared when location is refused. With it, the map opens on the
 * visitor even where the browser can't say location is allowed (iOS), asking
 * if it must: they chose to use their location here before. It holds no
 * identifier and is never sent (README, Privacy). Storage that throws or is
 * off: never located before, so the map opens on the city.
 */
const KEY = 'solycerveza.located'

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null

export function locatedBefore(storage: Store): boolean {
  try {
    return storage?.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function rememberLocated(storage: Store, located: boolean): void {
  try {
    if (located) storage?.setItem(KEY, '1')
    else storage?.removeItem(KEY)
  } catch {
    // Private mode or storage off: the map opens on the city next time.
  }
}
