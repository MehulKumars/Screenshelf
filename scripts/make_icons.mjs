// Draws every icon from one set of shapes. Usage: node scripts/make_icons.mjs
import { createRequire } from "node:module";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const out = path.join(import.meta.dirname, "../assets");

const gradient = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
/** A hand of screenshots, the middle one with its match lit and underlined, exactly as search shows it. */
const art = `
  <defs>${gradient("left", "#8d5bea", "#4a2aa3")}${gradient("right", "#ff8a5c", "#d5432f")}
    <filter id="soft" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="14" stdDeviation="22" flood-color="#000" flood-opacity=".42"/></filter></defs>
  <g filter="url(#soft)"><rect x="236" y="306" width="262" height="470" rx="50" fill="url(#left)" transform="rotate(-13 367 760)"/></g>
  <g filter="url(#soft)"><rect x="526" y="306" width="262" height="470" rx="50" fill="url(#right)" transform="rotate(13 657 760)"/></g>
  <g filter="url(#soft)"><rect x="366" y="232" width="292" height="548" rx="56" fill="#ffffff"/></g>
  <rect x="414" y="352" width="118" height="30" rx="15" fill="#d6d6dc"/>
  <rect x="414" y="418" width="196" height="52" rx="16" fill="#0b0b0c"/>
  <rect x="414" y="488" width="196" height="20" rx="10" fill="#ffc92e"/>
  <rect x="414" y="548" width="158" height="30" rx="15" fill="#d6d6dc"/>
  <rect x="414" y="604" width="100" height="30" rx="15" fill="#d6d6dc"/>`;
/** One colour, for Android's themed icons: the system tints whatever is solid. */
const mono = `
  <defs><mask id="gap"><rect width="1024" height="1024" fill="#fff"/><rect x="340" y="206" width="344" height="600" rx="78" fill="#000"/></mask>
    <mask id="cut"><rect width="1024" height="1024" fill="#fff"/><rect x="414" y="418" width="196" height="90" rx="20" fill="#000"/></mask></defs>
  <g mask="url(#gap)" fill="#fff" fill-opacity=".62"><rect x="236" y="306" width="262" height="470" rx="50" transform="rotate(-13 367 760)"/><rect x="526" y="306" width="262" height="470" rx="50" transform="rotate(13 657 760)"/></g>
  <rect x="366" y="232" width="292" height="548" rx="56" fill="#fff" mask="url(#cut)"/>`;
const svg = (body, view = "0 0 1024 1024") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="100%" height="100%">${body}</svg>`;

const files = {
  "icon.png": [1024, svg(art), "#0b0b0d"],
  // Android crops adaptive icons to the middle two thirds, so the art sits in a wider canvas.
  "icon-foreground.png": [1024, svg(art, "-190 -200 1404 1404")],
  "icon-mono.png": [1024, svg(mono, "-190 -200 1404 1404")],
  "splash.png": [480, svg(art, "140 130 744 744")],
};

const browser = await chromium.launch();
for (const [name, [size, body, background]] of Object.entries(files)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:${background ?? "transparent"}">${body}</body>`);
  await page.screenshot({ path: path.join(out, name), omitBackground: true });
  await page.close();
}
await browser.close();
