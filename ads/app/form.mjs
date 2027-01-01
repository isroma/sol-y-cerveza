// "Sugerir un cambio" filled in on the app's own form, at a made-up bar name. The bot check and the API are stubbed: nothing leaves the machine.
import { open, view, idle } from "./lib.mjs";
import { readFileSync } from "node:fs";
const NAME = "El bar de siempre",
  d = JSON.parse(
    readFileSync(
      new URL("../../web/public/data/terraces.json", import.meta.url),
    ),
  );
for (const l of Object.values(d))
  if (Array.isArray(l))
    for (const v of l) if (v.name === "Cerveceria El Pilar") v.name = NAME;
const { b, ctx, page } = await open("/?t=17:00", "2026-12-23T17:00:00+01:00", {
  width: 410,
  height: 777,
});
await ctx.route(/\/data\/terraces\.json/, (r) =>
  r.fulfill({ contentType: "application/json", body: JSON.stringify(d) }),
);
await page.reload();
await page.locator(".map-legend").waitFor();
await page.waitForFunction(() => window.__map);
await ctx.route(/challenges\.cloudflare\.com/, (r) =>
  r.fulfill({
    contentType: "text/javascript",
    body: `window.turnstile={render:(el,o)=>{setTimeout(()=>o.callback('t'),20);return '1'},execute:()=>{},remove:()=>{}}`,
  }),
);
await view(page, {
  center: [-6.983451, 38.866884],
  zoom: 16.6,
  pitch: 55,
  bearing: 0,
});
await idle(page);
console.log(
  await page.evaluate((n) => {
    const e = document.querySelector(`[aria-label^="${n}:"]`);
    e?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    return e?.getAttribute("aria-label");
  }, NAME),
);
await page.waitForTimeout(1500);
await idle(page);
const shot = async (n) => {
  await idle(page);
  await page.screenshot({ path: `app/seq/s${n}.png` });
};
await page.evaluate(() =>
  [...document.querySelectorAll("button")]
    .find((b) => b.textContent.trim() === "Sugerir un cambio")
    .click(),
);
await page.waitForTimeout(1500);
await shot(0);
const inp = page.locator(".change input[inputmode=decimal]");
for (const [i, t] of [
  [1, "1"],
  [2, "1,"],
  [3, "1,5"],
  [4, "1,50"],
]) {
  await inp.fill(t);
  await shot(i);
}
await page.evaluate(() => document.activeElement.blur());
console.log(
  await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        ".change [role=switch],.change [aria-label]",
      ),
    ].map((e) => e.getAttribute("aria-label") || e.textContent),
  ),
);
await page.evaluate(() =>
  document.querySelector('.change [aria-label="Tiene terraza"]')?.click(),
);
await page.waitForTimeout(600);
await shot(5);
await b.close();
