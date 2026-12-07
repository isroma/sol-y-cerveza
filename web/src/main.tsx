import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './index.css'
import { listenForBackButton } from './native/backButton.ts'
import { keepKeyboardDoneButton } from './native/keyboard.ts'
import { isNativeApp } from './native/systemBars.ts'
import { registerServiceWorker } from './registerServiceWorker.ts'
import { startTelemetry } from './telemetry.ts'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// Before the first render, so the page load counts before a linked card's open.
startTelemetry()

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

registerServiceWorker()

// In the iOS and Android apps: app-like touch (styles/base.css) and Android's back button.
if (isNativeApp()) {
  document.documentElement.classList.add('native-app')
  listenForBackButton().catch(() => {})
  keepKeyboardDoneButton().catch(() => {})
}
