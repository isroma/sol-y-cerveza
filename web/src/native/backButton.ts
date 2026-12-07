import { useEffect, useRef } from 'react'
import { isNativeApp } from './systemBars.ts'

type Handler = () => void

/** What Android's back button closes, the most recently opened last. */
const stack: Handler[] = []

/** Adds a close handler on top; the returned function removes it. */
export function pushBack(handler: Handler): () => void {
  stack.push(handler)
  return () => {
    const index = stack.lastIndexOf(handler)
    if (index !== -1) stack.splice(index, 1)
  }
}

/** Runs the topmost close handler; false when nothing is open. */
export function handleBack(): boolean {
  const top = stack.at(-1)
  if (!top) return false
  top()
  return true
}

/**
 * While `open`, Android's back button runs `close` before anything opened
 * earlier (the card's back before the card, the menu over a card). With
 * nothing open, back leaves the app, as Android apps do.
 */
export function useBackButton(open: boolean, close: Handler): void {
  const closeRef = useRef(close)
  useEffect(() => {
    closeRef.current = close
  })
  useEffect(() => {
    if (!open) return
    return pushBack(() => closeRef.current())
  }, [open])
}

/**
 * Listens for Android's back button in the app (@capacitor/app, loaded only
 * there). Without a listener Capacitor closes the app at once, whatever is
 * open. iOS has no back button; the website keeps the browser's.
 */
export async function listenForBackButton(): Promise<void> {
  if (!isNativeApp()) return
  const { App } = await import('@capacitor/app')
  await App.addListener('backButton', () => {
    if (!handleBack()) void App.exitApp()
  })
}
