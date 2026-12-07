import type { CapacitorConfig } from '@capacitor/cli'
import { KeyboardResize } from '@capacitor/keyboard'

const config: CapacitorConfig = {
  appId: 'io.github.isroma.solycerveza',
  appName: 'Sol y Cerveza',
  // Vite's output. `base: './'` in vite.config.ts keeps asset paths relative, as Capacitor needs.
  webDir: 'dist',
  // The layout fills the screen (100dvh) and its lists scroll inside, so the
  // WebView itself never needs to: with its scroll on, iOS scrolls the whole
  // page up for the keyboard and leaves it shifted.
  ios: { scrollEnabled: false },
  plugins: {
    // The keyboard shrinks the WebView instead of covering the page, so a
    // panel at the bottom (adding a bar, the card's price) stays above it.
    Keyboard: { resize: KeyboardResize.Native, resizeOnFullScreen: true },
  },
}

export default config
