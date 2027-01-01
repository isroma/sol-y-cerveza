// Captions as strips of cut paper: two hand-cut versions of each, alternated for the stop-motion jitter.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(
  new URL("../../web/package.json", import.meta.url),
)("playwright");
// [from s, to s, y of first strip px, [[text, colour, seconds after "from"]...]]
// Written by the film's own captions file (paco.py), from the voice's timing. Captions at y 60 sit over a phone and are smaller.
const { lines: C, end: END } = JSON.parse(readFileSync("caplist.json", "utf8"));
mkdirSync("caps", { recursive: true });
let s = 5;
const R = () => (s = (s * 16807) % 2147483647) / 2147483647,
  j = (a) => (R() * 2 - 1) * a;
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1080, height: 260 } });
const out = [];
for (const [i, [a, z, y, L]] of C.entries())
  for (const [k, [t, c, d]] of L.entries()) {
    const tilt = j(1.5),
      size = y === 60 ? (t.length > 22 ? 58 : 66) : t.length > 21 ? 68 : 78;
    for (const v of [0, 1]) {
      const pts = [];
      for (let q = 0; q <= 7; q++)
        pts.push(`${(q / 7) * 100}% ${3 + R() * 6}%`);
      pts.push(`${98.6 + R()}% 50%`);
      for (let q = 7; q >= 0; q--)
        pts.push(`${(q / 7) * 100}% ${97 - R() * 6}%`);
      pts.push(`${R() * 1.3}% 50%`);
      const [bg, fg] = {
        c: ["#FFF6E2", "#1F2328"],
        y: ["#FFC02E", "#1F2328"],
        k: ["#2B2725", "#FFF6E2"],
      }[c];
      await p.setContent(
        `<body style="margin:0;height:260px;display:grid;place-items:center;background:transparent"><div style="filter:drop-shadow(0 3px 2px rgba(40,20,5,.35)) drop-shadow(0 12px 14px rgba(40,20,5,.28));rotate:${tilt + j(0.35)}deg"><div style="clip-path:polygon(${pts});background:${bg} url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22300%22 height=%22300%22><filter id=%22n%22><feTurbulence type=%22fractalNoise%22 baseFrequency=%22.7%22 numOctaves=%223%22 seed=%22${v + 1}%22/><feColorMatrix values=%220 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .16 0%22/></filter><rect width=%22300%22 height=%22300%22 filter=%22url(%23n)%22/></svg>');color:${fg};font:800 ${size * 1.04}px/1.05 system-ui;letter-spacing:-.02em;padding:${size * 0.3}px ${size * 0.48}px;white-space:nowrap">${t}</div></div>`,
      );
      const w = await p.evaluate(
        () => document.querySelector("div>div").getBoundingClientRect().width,
      );
      if (w > 1010) console.log("WIDE", t, w);
      await p.screenshot({
        path: `caps/${i}_${k}_${v}.png`,
        omitBackground: true,
      });
    }
    out.push({
      n: `${i}_${k}`,
      a: a + d,
      z,
      y: y + k * size * 1.72 + 0 - 130 + size * 0.8,
      dir: k % 2 ? 1 : -1,
    });
  }
// The end card's two lines, set like the app: ink on the wall, and an ink pill.
for (const [n, y, a, h] of [
  [
    "e0",
    1392,
    END[0],
    '<b style="font:600 47px/1 system-ui;color:#4b5563;letter-spacing:-.01em">Las terrazas de Badajoz al sol</b>',
  ],
  [
    "e1",
    1505,
    END[1],
    '<b style="font:700 40px/1 system-ui;color:#fff;background:#1f2328;border-radius:99px;padding:26px 44px;box-shadow:0 10px 22px rgba(80,50,10,.25)">isroma.github.io/sol-y-cerveza</b>',
  ],
]) {
  await p.setContent(
    `<body style="margin:0;height:260px;display:grid;place-items:center;background:transparent">${h}`,
  );
  for (const v of [0, 1])
    await p.screenshot({ path: `caps/${n}_${v}.png`, omitBackground: true });
  out.push({ n, a, z: 99, y: y - 130, dir: 0, end: true });
}
writeFileSync("caps/caps.json", JSON.stringify(out));
await b.close();
