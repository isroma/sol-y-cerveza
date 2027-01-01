// The phone moving the hour from 14:30 to 17:00: one screen per film frame, and slider.json with the minute each one shows.
import { open, view, setTime, idle } from "./lib.mjs";
import { writeFileSync } from "node:fs";
const { b, page } = await open("/?t=14:30", "2026-12-23T14:30:00+01:00"),
  ease = (k) => k * k * (3 - 2 * k),
  geo = [];
const V = { center: [-6.98495, 38.86835], zoom: 16.4, pitch: 50, bearing: 12 };
await view(page, V);
for (let f = 238; f < 283; f++) {
  const k = ease(Math.max(0, Math.min(1, (f - 244) / 24))),
    m = Math.round((870 + 150 * k) / 5) * 5;
  await view(page, { ...V, bearing: 12 + (f - 238) * 0.12 });
  await setTime(page, m);
  await page.waitForTimeout(120);
  await idle(page);
  await page.screenshot({ path: `app/seq/${String(f).padStart(4, "0")}.png` });
  geo.push({ f, m });
}
writeFileSync("app/slider.json", JSON.stringify(geo));
await b.close();
