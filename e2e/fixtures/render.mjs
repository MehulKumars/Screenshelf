// Draws the sample screenshots and writes what a text recogniser would see on them.
// Usage: node e2e/fixtures/render.mjs
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { screens } from "./screens.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const out = path.join(import.meta.dirname, "images");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 });
const all = [];

for (const s of screens) {
  await page.setContent(s.html);
  const d = s.at.replace(/[-:]/g, "").replace("T", "-") + "00";
  const file = `Screenshot_${d}${s.app ? "_" + s.app : ""}.png`;
  await page.screenshot({ path: path.join(out, file) });

  const lines = await page.evaluate(() => {
    const found = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode;
      for (const m of n.data.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(n, m.index);
        r.setEnd(n, m.index + m[0].length);
        const b = r.getClientRects()[0];
        if (b && b.width && b.bottom <= 780) found.push({ t: m[0], x: b.left, y: b.top, w: b.width, h: b.height });
      }
    }
    // Words on the same baseline, close together, are one line.
    found.sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [];
    for (const w of found) {
      const row = rows.find((r) => Math.abs(r.at(-1).y + r.at(-1).h / 2 - w.y - w.h / 2) < 4 && w.x - r.at(-1).x - r.at(-1).w < w.h * 0.7 && w.x >= r.at(-1).x);
      if (row) row.push(w);
      else rows.push([w]);
    }
    const f = (n) => Math.round(n * 1e4) / 1e4;
    return rows.map((r) => {
      const x = Math.min(...r.map((w) => w.x)), y = Math.min(...r.map((w) => w.y));
      const x2 = Math.max(...r.map((w) => w.x + w.w)), y2 = Math.max(...r.map((w) => w.y + w.h));
      return { t: r.map((w) => w.t).join(" "), x: f(x / 360), y: f(y / 780), w: f((x2 - x) / 360), h: f((y2 - y) / 780), wx: r.flatMap((w) => [f(w.x / 360), f(w.w / 360)]) };
    });
  });

  // The same picture hash the native readers use: 9x8 greyscale, one bit per neighbour comparison.
  const { hash, grid } = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: 9, height: 8 });
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, 9, 8);
    const p = g.getImageData(0, 0, 9, 8).data;
    const v = (x, y) => { const i = (y * 9 + x) * 4; return p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114; };
    let bits = "";
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += v(x, y) < v(x + 1, y) ? 1 : 0;
    c.width = 8;
    c.height = 16;
    const g2 = c.getContext("2d");
    g2.imageSmoothingQuality = "high";
    g2.drawImage(img, 0, 0, 8, 16);
    const q = g2.getImageData(0, 0, 8, 16).data;
    let grid = "";
    for (let i = 0; i < 128; i++) grid += [0, 1, 2].map((k) => q[i * 4 + k].toString(16).padStart(2, "0")).join("");
    return { hash: bits.match(/.{4}/g).map((b) => parseInt(b, 2).toString(16)).join(""), grid };
  }, "data:image/png;base64," + (await page.screenshot()).toString("base64"));

  all.push({ id: s.id, file, width: 720, height: 1560, takenAt: s.at + ":00+05:30", raw: { lines, labels: (s.labels ?? []).map(([name, c]) => ({ name, c })), hash, grid } });
}

await browser.close();
writeFileSync(path.join(import.meta.dirname, "screens.json"), JSON.stringify(all));
console.log(all.length, "screens", createHash("sha1").update(JSON.stringify(all)).digest("hex").slice(0, 8));
