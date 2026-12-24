// Draws every icon from one set of shapes. Usage: node scripts/make_icons.mjs
import { createRequire } from "node:module";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const out = path.join(import.meta.dirname, "../assets");

// Phone screens standing on a shelf like books, one of them pulled forward and marked.
const art = (c) => `<g transform="translate(512 512) scale(1.2) translate(-512 -510)">
  <rect x="250" y="352" width="132" height="320" rx="24" fill="${c.a}"/>
  <rect x="398" y="296" width="148" height="376" rx="26" fill="${c.b}"/>
  <rect x="430" y="392" width="84" height="26" rx="6" fill="${c.mark}"/>
  <rect x="430" y="438" width="60" height="16" rx="8" fill="${c.line}"/>
  <rect x="430" y="470" width="74" height="16" rx="8" fill="${c.line}"/>
  <g transform="rotate(-14 634 676)"><rect x="634" y="356" width="132" height="320" rx="24" fill="${c.a}"/></g>
  <rect x="206" y="690" width="612" height="34" rx="17" fill="${c.shelf}"/></g>`;
const colour = { a: "#8fc3c6", b: "#ffffff", mark: "#ffd24a", line: "#b9cfd2", shelf: "#ffd24a" };
const mono = { a: "#ffffff99", b: "#ffffff", mark: "#00000066", line: "#00000033", shelf: "#ffffff" };
const svg = (body, view = "0 0 1024 1024") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="100%" height="100%">${body}</svg>`;

const files = {
  "icon.png": [1024, svg(`<rect width="1024" height="1024" fill="#0e5561"/>${art(colour)}`), "#0e5561"],
  // Android crops adaptive icons to the middle two thirds, so the art sits in a wider canvas.
  "icon-foreground.png": [1024, svg(art(colour), "-150 -150 1324 1324")],
  "icon-mono.png": [1024, svg(art(mono), "-150 -150 1324 1324")],
  "splash.png": [480, svg(`<rect x="112" y="112" width="800" height="800" rx="190" fill="#0e5561"/>${art(colour)}`, "112 112 800 800")],
};

const browser = await chromium.launch();
for (const [name, [size, body, background]] of Object.entries(files)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:${background ?? "transparent"}">${body}</body>`);
  await page.screenshot({ path: path.join(out, name), omitBackground: true });
  await page.close();
}
await browser.close();
