// Regenerates the README's screenshots (docs/images/: desktop.jpg, and map.jpg,
// card.jpg and overview.jpg on a phone) from the app as it is: the committed
// terraces.json with its real prices, and the live site's LiDAR buildings,
// trees and bridges (gitignored here, see docs/pipeline.md#map-shadows).
//
//   cd web && npm run readme-images
//
// Starts Vite's dev server in-process, drives Playwright's Chromium headless
// at 1280 × 800 and at a 390 × 844 phone viewport (scaled to 600 × 1298), with
// the clock pinned to an October afternoon (trees in leaf). The API is set but
// every call to it is blocked, so the card has its "Sugerir un cambio" button
// and nothing but the committed data shows. Needs Playwright's Chromium (`npx playwright install
// chromium`) and ffmpeg (JPEG encoding); network for the live site's files.

import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const LIVE = 'https://isroma.github.io/sol-y-cerveza/data/'
const LIDAR_FILES = /\/data\/(buildings|trees|bridge-mesh)\.json$/
const imagesDir = fileURLToPath(new URL('../../docs/images/', import.meta.url))

/** 15 Oct 2026 at a Madrid time (UTC+2 then). */
const at = (clock) => new Date(`2026-10-15T${clock}:00+02:00`)

const EL_PILAR = 'overture:a7f4d1ac-83f8-4098-9d70-8732a2d95e0d'
const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 600 / 390,
  isMobile: true,
  hasTouch: true,
}
const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }
const SHOTS = [
  { name: 'desktop', clock: '14:45', venue: EL_PILAR, device: DESKTOP },
  {
    name: 'map',
    clock: '12:30',
    view: { center: [-6.9846, 38.8688], zoom: 17, pitch: 58, bearing: -15 },
  },
  { name: 'card', clock: '14:45', venue: EL_PILAR },
  {
    name: 'overview',
    clock: '14:45',
    view: { center: [-6.985, 38.87], zoom: 14.7, pitch: 0, bearing: 0 },
  },
]

// A made-up API host (blocked below) and Turnstile's always-pass test key.
const API = 'https://api.invalid'
process.env['VITE_PRICES_API'] = API
process.env['VITE_TURNSTILE_SITE_KEY'] = '1x00000000000000000000AA'

const server = await createServer({
  configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
  server: { port: 0, strictPort: false },
  logLevel: 'error',
})
await server.listen()
const origin = server.resolvedUrls?.local[0]
if (!origin) throw new Error('Vite gave no local URL')

const browser = await chromium.launch(
  process.env['PW_CHROMIUM_PATH']
    ? { executablePath: process.env['PW_CHROMIUM_PATH'] }
    : {},
)
const work = await mkdtemp(join(tmpdir(), 'readme-images-'))
try {
  for (const shot of SHOTS) {
    const context = await browser.newContext({
      ...(shot.device ?? PHONE),
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    })
    // No first-visit tour over the shot.
    await context.addInitScript(() =>
      localStorage.setItem('solycerveza.tourSeen', '1'),
    )
    await context.route(`${API}/**`, (route) => route.abort())
    await context.route(LIDAR_FILES, async (route) => {
      const name = new URL(route.request().url()).pathname.split('/').pop()
      const response = await fetch(`${LIVE}${name}`)
      await route.fulfill({
        contentType: 'application/json',
        body: Buffer.from(await response.arrayBuffer()),
      })
    })
    const page = await context.newPage()
    await page.clock.setFixedTime(at(shot.clock))
    const query = shot.venue
      ? `?t=${shot.clock}&v=${shot.venue}`
      : `?t=${shot.clock}`
    await page.goto(`${origin}${query}`)
    await page.waitForFunction(() => window.__map !== undefined, null, {
      timeout: 30_000,
    })
    if (shot.view)
      await page.evaluate((view) => window.__map?.jumpTo(view), shot.view)
    // Let the camera, the LiDAR layers and the card settle.
    await page.waitForFunction(() => window.__map?.isMoving() === false)
    await page.waitForTimeout(5_000)
    const png = join(work, `${shot.name}.png`)
    await page.screenshot({ path: png })
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      png,
      '-q:v',
      '3',
      join(imagesDir, `${shot.name}.jpg`),
    ])
    process.stdout.write(`docs/images/${shot.name}.jpg\n`)
    await context.close()
  }
} finally {
  await browser.close()
  await server.close()
  await rm(work, { recursive: true, force: true })
}
