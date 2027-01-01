import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(
  new URL("../../web/package.json", import.meta.url),
);
const { chromium } = require("playwright");
const O = "http://localhost:5173";
mkdirSync("app/seq", { recursive: true });
// Opens the app on a fixed day and hour, with the API stubbed: nothing leaves the machine.
export async function open(path, now, vp = { width: 350, height: 664 }) {
  const b = await chromium.launch({
    headless: true,
    channel: "chrome",
    args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
  });
  const ctx = await b.newContext({
    viewport: vp,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
  });
  await ctx.clock.setFixedTime(new Date(now));
  await ctx.addInitScript(() =>
    localStorage.setItem("solycerveza.tourSeen", "1"),
  );
  await ctx.route(/\/v1\/prices/, (r) =>
    r.fulfill({ contentType: "application/json", body: '{"prices":[]}' }),
  );
  await ctx.route(/\/v1\/sun/, (r) =>
    r.fulfill({
      contentType: "application/json",
      body: '{"corrections":[],"shade":[]}',
    }),
  );
  await ctx.route(/\/v1\/(changes|events)/, (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
  const page = await ctx.newPage();
  await page.goto(O + path);
  await page.locator(".map-legend").waitFor({ timeout: 30000 });
  await page.waitForFunction(() => window.__map);
  await idle(page);
  return { b, ctx, page };
}
export const idle = (page) =>
  page.evaluate(
    () =>
      new Promise((r) => {
        const m = window.__map;
        const done = () =>
          requestAnimationFrame(() => requestAnimationFrame(() => r()));
        if (m.loaded() && !m.isMoving() && m.areTilesLoaded())
          return setTimeout(done, 60);
        m.once("idle", done);
        setTimeout(done, 6000);
      }),
  );
export const view = (page, v) =>
  page.evaluate((v) => {
    window.__map.jumpTo(v);
  }, v);
export const setTime = (page, v) =>
  page.evaluate((v) => {
    const i =
      document.querySelector(".time-footer .time-slider") ||
      document.querySelector(".time-slider");
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(i, String(v));
    i.dispatchEvent(new Event("input", { bubbles: true }));
  }, v);
