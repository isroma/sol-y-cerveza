/** The live privacy page (public/privacidad.html); the store listings use it too (docs/store-listing.md). */
export const PRIVACY_URL =
  'https://isroma.github.io/sol-y-cerveza/privacidad.html'

type PrivacyLink = { href: string; target?: '_blank'; rel?: 'noreferrer' }

/**
 * Where the legend's "Privacidad" link goes. The website opens the page in
 * the same tab, next to the app. The iOS and Android apps open the live page
 * in the system browser, so the policy never waits for an app release.
 * The website's link keeps its referrer: privacidad.html reads it to go
 * back to the map as it was.
 */
export function privacyLink(nativeApp: boolean): PrivacyLink {
  return nativeApp
    ? { href: PRIVACY_URL, target: '_blank', rel: 'noreferrer' }
    : { href: './privacidad.html' }
}
