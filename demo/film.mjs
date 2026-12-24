// Films the real interface one frame at a time, by holding the page's clock and moving it on 1/30 s for each picture.
// Usage: npx expo export --platform web, then node demo/film.mjs <scene> [--look 1.5,3]   (see demo/make.sh)
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { scenes } from "./scenes.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = import.meta.dirname;
const root = path.join(here, "..");
const out = process.env.OUT ?? path.join(root, "demo-out");
const FPS = 30;
const SCALE = Number(process.env.SCALE ?? 2); // Drawn at twice the size and reduced, so slow moves stay smooth.

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".png": "image/png", ".webp": "image/webp", ".ttf": "font/ttf", ".css": "text/css", ".json": "application/json" };
const places = [["/demo/", here], ["/fonts/", path.join(root, "node_modules/@expo-google-fonts/host-grotesk")], ["/samples/", path.join(root, "e2e/fixtures/images")], ["/sqlite/", path.join(root, "node_modules/@sqlite.org/sqlite-wasm/dist")], ["/assets-app/", path.join(root, "assets")]];
function serve() {
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const place = places.find(([p]) => url.startsWith(p));
    let file = place ? path.join(place[1], url.slice(place[0].length)) : path.join(root, "dist", url);
    if (!existsSync(file) || !statSync(file).isFile()) file = path.join(root, "dist/index.html");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    if (url.includes("/_expo/") && file.endsWith(".js")) {
      // A browser has no camera cutout or home bar. This gives the page the same margins a phone would.
      return res.end(readFileSync(file, "utf8").replaceAll("Object.freeze({top:0,right:0,bottom:0,left:0})", "Object.freeze({top:44,right:0,bottom:14,left:0})"));
    }
    createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, () => r(server)));
}

const [name, flag, moments] = process.argv.slice(2);
const scene = scenes[name];
if (!scene) throw new Error(`Scenes: ${Object.keys(scenes).join(", ")}`);
mkdirSync(out, { recursive: true });

const server = await serve();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: SCALE, colorScheme: scene.scheme ?? "dark", locale: "en-IN", timezoneId: "Asia/Kolkata", permissions: ["clipboard-read", "clipboard-write"] });
page.on("pageerror", (e) => console.error("page:", e.message));
await page.clock.install({ time: new Date("2026-12-24T09:41:00+05:30") });
await page.goto(`http://localhost:${server.address().port}/demo/${scene.page ?? "stage.html"}`);
await page.evaluate((p) => window.plan(p), scene.plan);
await page.evaluate(() => document.fonts.ready);

/** Real time for work the held clock does not cover, such as the database. */
const settle = (ms = 25) => new Promise((r) => setTimeout(r, ms));
let app;
const events = [];
let now = 0;
let finger = { x: 0, y: 0, on: 0 };

const tools = {
  page,
  get app() { return app; },
  mark: (kind, extra) => events.push({ kind, at: now, ...extra }),
  /** Let the app run without filming. */
  async skip(ms) {
    for (let i = 0; i < ms; i += 100) {
      await page.clock.runFor(100);
      await settle(12);
    }
  },
  /** The middle of something in the app, in the app's own coordinates. */
  async find(label, { last = false, text = false, dx = 0, dy = 0 } = {}) {
    const all = text ? app.getByText(label, { exact: typeof label === "string" }) : app.getByLabel(label, { exact: typeof label === "string" });
    const el = last ? all.last() : all.first();
    const b = await el.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    return { x: b.x + dx, y: b.y + dy };
  },
  /** Fires at the app itself, because the stage moves and scales the page around it. */
  pointer: (type, p) => app.evaluate(([t, x, y]) => {
    const el = document.elementFromPoint(x, y) ?? document.body;
    window.__held = t === "down" ? el : window.__held ?? el;
    const target = t === "down" ? el : window.__held;
    const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, pageX: x, pageY: y, pointerId: 1, pointerType: "touch", isPrimary: true, button: t === "move" ? -1 : 0, buttons: t === "up" ? 0 : 1, pressure: t === "up" ? 0 : 0.5, view: window };
    target.dispatchEvent(new PointerEvent(`pointer${t}`, o));
    const touch = new Touch({ identifier: 1, target, clientX: x, clientY: y, screenX: x, screenY: y, pageX: x, pageY: y });
    const kind = { down: "touchstart", move: "touchmove", up: "touchend" }[t];
    target.dispatchEvent(new TouchEvent(kind, { bubbles: true, cancelable: true, composed: true, touches: t === "up" ? [] : [touch], targetTouches: t === "up" ? [] : [touch], changedTouches: [touch] }));
    if (t === "up") {
      const end = document.elementFromPoint(x, y);
      if (end === target || target.contains(end)) for (const m of ["mousedown", "mouseup", "click"]) target.dispatchEvent(new MouseEvent(m, { ...o, detail: 1 }));
      if (/INPUT|TEXTAREA/.test(target.tagName)) { window.focus(); target.focus({ preventScroll: true }); }
      window.__held = null;
    }
  }, [type, p.x, p.y]),
  /** Moves whatever scrolls under a point, as a flick would. The browser does its own scrolling and ignores made-up fingers. */
  scrollTo: (p, y) => app.evaluate(([x, py, top]) => {
    let e = document.elementFromPoint(x, py);
    while (e && !(e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
    if (e) e.scrollTop = top;
  }, [p.x, p.y, y]),
  async press(label) {
    const all = app.getByLabel(label, { exact: typeof label === "string" });
    await all.last().evaluate((el) => {
      const r = el.getBoundingClientRect();
      if (r.top > 60 && r.bottom < innerHeight - 90) return;
      let e = el.parentElement;
      while (e && !(e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
      if (e) e.scrollTop += r.top - innerHeight / 2;
    });
    await tools.skip(200);
    const p = await tools.find(label, { last: true });
    await tools.pointer("down", p);
    await page.clock.runFor(60);
    await tools.pointer("up", p);
  },
  finger: (x, y, on) => (finger = { x, y, on }),
};

if (!scene.page) {
  for (let i = 0; i < 100 && !app; i++) {
    app = page.frames().find((f) => f !== page.mainFrame() && f.url().startsWith("http"));
    await settle(50);
  }
  await tools.skip(1500);
  await settle(800);
  const allow = app.getByText("Allow photo access");
  for (let i = 0; i < 60 && !(await allow.count()); i++) await tools.skip(200);
  await allow.click();
  await tools.skip(4500);
  await scene.before?.(tools);
}

// Until now the clock has also been ticking by itself. From here on it moves only when a frame is drawn.
await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000));
const began = await app?.evaluate(() => performance.now());
const length = Math.round(scene.length * FPS);
const script = scene.script?.(tools) ?? [];
let next = 0;
let steps = 0;
async function step(frame) {
  steps++;
  now = frame / FPS;
  for (; next < script.length && script[next][0] <= now + 1e-6; next++) await script[next][1]();
  await page.clock.runFor(frame % 3 === 2 ? 34 : 33);
  await settle(scene.page ? 0 : 6);
  await page.evaluate(([t, f]) => { window.seek(t); window.touch?.(f.x, f.y, f.on); }, [now, finger]);
}
const shoot = () => page.screenshot({ type: "jpeg", quality: 93 });
const uint = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
/** How long the shutter stays open: half of each frame, as on a film camera. */
const SHUTTER = 0.5 / FPS;
/** One picture when nothing much moves, more the further things travel while the shutter is open. */
async function exposures() {
  const far = await page.evaluate(([a, b]) => { const p = window.probe(a), q = window.probe(b); return Math.max(...p.map((v, i) => Math.abs(v - q[i]))); }, [now, now + SHUTTER]);
  return far < 2 ? 1 : Math.min(15, Math.max(3, Math.ceil(far / 3)));
}

if (flag === "--look") {
  const wanted = moments.split(",").map(Number);
  for (let f = 0; f < length && wanted.length; f++) {
    await step(f);
    if (now >= wanted[0] - 1e-6) writeFileSync(path.join(out, `look-${name}-${wanted.shift()}.jpg`), await shoot());
  }
} else {
  const file = path.join(out, `${name}.mp4`), part = path.join(out, `${name}.part.mp4`);
  const video = spawn("python3", [path.join(here, "blend.py"), part, String(FPS)], { stdio: ["pipe", "inherit", "inherit"] });
  const send = async (b) => { if (!video.stdin.write(b)) await new Promise((r) => video.stdin.once("drain", r)); };
  const start = Date.now();
  let taken = 0;
  for (let f = 0; f < length; f++) {
    await step(f);
    const n = await exposures();
    await send(uint(n));
    for (let k = 0; k < n; k++) {
      if (k) await page.evaluate((t) => window.seek(t), now + (SHUTTER * k) / n);
      const jpg = await shoot();
      await send(uint(jpg.length));
      await send(jpg);
    }
    taken += n;
  }
  video.stdin.end();
  const code = await new Promise((r) => video.on("close", r));
  if (code !== 0) throw new Error(`the video writer stopped with ${code}`);
  renameSync(part, file);
  writeFileSync(path.join(out, `${name}.json`), JSON.stringify(events));
  console.log(`${name}: ${length} frames from ${taken} pictures, ${((Date.now() - start) / 1000).toFixed(0)} s`);
}
if (app) {
  const ran = (await app.evaluate(() => performance.now())) - began;
  if (Math.abs(ran - steps * (1000 / FPS)) > 60) throw new Error(`the app's clock ran ${ran.toFixed(0)} ms during ${steps} frames, so its motion is the wrong speed`);
}
await browser.close();
server.close();
