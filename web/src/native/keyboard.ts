import { isNativeApp } from './systemBars.ts'

/**
 * Keeps iOS's bar above the keyboard (‹ › and ✓), which @capacitor/keyboard
 * hides by default: the price field's decimal pad has no return key, so ✓ is
 * the way to close it without tapping the map (which closes the card).
 * Android has no such bar, and the back button closes its keyboard.
 */
export async function keepKeyboardDoneButton(): Promise<void> {
  if (!isNativeApp()) return
  const { Capacitor } = await import('@capacitor/core')
  if (Capacitor.getPlatform() !== 'ios') return
  const { Keyboard } = await import('@capacitor/keyboard')
  await Keyboard.setAccessoryBarVisible({ isVisible: true })
}
