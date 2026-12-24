// Drives the real release build on an emulator: real files, real text recognition, real encrypted database.
// Usage: node e2e/android.mjs path/to/app.apk     (needs a booted emulator that allows `adb root`)
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const APP = "com.mehulkumars.screenshelf";
const PIN = "1234";
const FOLDER = "/sdcard/Pictures/Screenshots";
const images = path.join(import.meta.dirname, "fixtures/images");
const out = path.join(import.meta.dirname, "output");
mkdirSync(out, { recursive: true });

const adb = (...args) => execFileSync("adb", args, { encoding: "utf8", maxBuffer: 64e6, stdio: ["ignore", "pipe", "pipe"] });
const sh = (cmd) => adb("shell", cmd);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let shot = 0;
const picture = (name) => writeFileSync(path.join(out, `${String(++shot).padStart(2, "0")}-${name}.png`), execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 64e6 }));

const unescape = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Everything on screen that has words, with where to tap it. */
function screen() {
  let xml = "";
  try {
    sh("uiautomator dump /sdcard/ui.xml >/dev/null 2>&1");
    xml = sh("cat /sdcard/ui.xml");
  } catch {
    return [];
  }
  return [...xml.matchAll(/<node [^>]*>/g)].flatMap(([node]) => {
    const get = (k) => unescape(new RegExp(` ${k}="([^"]*)"`).exec(node)?.[1] ?? "");
    const words = [get("text"), get("content-desc")].filter(Boolean).join(" | ");
    const b = /bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"/.exec(node)?.slice(1).map(Number);
    return words && b ? [{ words, x: (b[0] + b[2]) >> 1, y: (b[1] + b[3]) >> 1, h: b[3] - b[1] }] : [];
  });
}

const fits = (n, want) => (want instanceof RegExp ? want.test(n.words) : n.words.includes(want));

async function waitFor(want, seconds = 20) {
  const end = Date.now() + seconds * 1000;
  let seen = [];
  while (Date.now() < end) {
    seen = screen();
    const hit = seen.filter((n) => fits(n, want) && n.h > 0).at(-1);
    if (hit) return hit;
    await sleep(400);
  }
  picture("missing");
  throw new Error(`Did not see ${want}. On screen: ${seen.map((n) => n.words).join(" / ").slice(0, 900)}`);
}
async function tap(want, seconds) {
  const n = await waitFor(want, seconds);
  sh(`input tap ${n.x} ${n.y}`);
  await sleep(700);
}
const swipeUp = () => sh("input swipe 500 1500 500 700 250");

const results = [];
async function step(name, job) {
  const t = Date.now();
  try {
    const note = await job();
    results.push({ ok: true, name });
    console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)${note ? `: ${note}` : ""}`);
  } catch (e) {
    results.push({ ok: false, name });
    console.log(`FAIL  ${name}: ${e.message}`);
    picture("failed");
  }
}

async function search(text, expected) {
  if (!screen().some((n) => n.words.includes("Search by voice"))) await tap(/^Search$/);
  const clear = screen().find((n) => n.words === "Clear" && n.x > 500);
  if (clear) sh(`input tap ${clear.x} ${clear.y}`);
  await tap("Describe the screenshot");
  sh(`input text '${text.replace(/ /g, "%s")}'`);
  await waitFor(expected, 12);
}

// --- Set up ----------------------------------------------------------------------------------------------------

adb("root");
adb("wait-for-device");
for (const s of ["window_animation_scale", "transition_animation_scale", "animator_duration_scale"]) sh(`settings put global ${s} 0`);
sh(`locksettings set-pin ${PIN}`);
sh(`mkdir -p ${FOLDER}`);
const files = readdirSync(images);
for (const f of files) adb("push", path.join(images, f), `${FOLDER}/${f}`);
sh("content call --uri content://media/ --method scan_volume --arg external_primary");
await sleep(3000);
adb("install", "-r", process.argv[2]);
sh(`pm grant ${APP} android.permission.READ_MEDIA_IMAGES`);
sh(`cmd locale set-app-locales ${APP} --locales en-IN`); // India turns Hindi reading on by default.
sh("logcat -c");
const inGallery = () => sh(`ls ${FOLDER} /sdcard/Pictures /sdcard/DCIM 2>/dev/null`);

// --- The test --------------------------------------------------------------------------------------------------

await step("opens to the welcome screen", async () => {
  const t = /TotalTime: (\d+)/.exec(sh(`am start -W -n ${APP}/.MainActivity`))?.[1];
  await waitFor("Allow photo access", 60);
  picture("welcome");
  return `cold start ${t} ms`;
});

await step(`finds and reads all ${files.length} screenshots`, async () => {
  await tap("Allow photo access");
  await waitFor(`${files.length} screenshots`, 60);
  const t = Date.now();
  const end = t + 300_000;
  while (screen().some((n) => /^(Read|Paused at) \d+ of/.test(n.words))) {
    if (Date.now() > end) throw new Error("still reading after five minutes");
    await sleep(1000);
  }
  picture("library");
  return `about ${((Date.now() - t) / files.length).toFixed(0)} ms each on this emulator`;
});

await step("dates come from the filenames", () => waitFor(/Yesterday|Earlier in|December/));

for (const [text, expected] of [
  ["shoes", "Court Low Sneakers"], ["paisa", "Sharma Medical"], ["sneekers", "Showing sneakers"], ["1250", "Sharma Medical"], ["flight", "Boarding pass"],
  ["blood report", "Complete blood count"], ["rent a house", "2 BHK apartment"], ["wifi password", "Private. Tap to view"], ["zebra", "No match"],
]) {
  await step(`search: ${text}`, async () => {
    await search(text, expected);
    if (["shoes", "paisa"].includes(text)) {
      await sleep(600);
      picture(`search-${text}`);
    }
  });
}

await step("reads Hindi", async () => {
  await search("society ki baithak", /./); // Only to leave the last search; the check is on the library below.
  sh("input keyevent 4");
  await tap(/^Library$/);
  for (let i = 0; i < 4; i++) {
    if (screen().some((n) => /[\u0900-\u097F]{3,}/.test(n.words))) return screen().find((n) => /[\u0900-\u097F]{3,}/.test(n.words)).words.slice(0, 60);
    swipeUp();
    await sleep(900);
  }
  throw new Error("no Hindi title in the library");
});

await step("opens a screenshot and finds the address on it", async () => {
  await search("electricity", "electricity bill");
  sh("input keyevent 111");
  await tap(/Matched: .*electricity/i);
  await waitFor("Copy text");
  await sleep(600);
  picture("detail");
  swipeUp();
  await waitFor("help@yamunapower");
  sh("input keyevent 4");
});

await step("moves a screenshot into the vault", async () => {
  const before = inGallery();
  await search("wifi password", "Private. Tap to view");
  sh("input keyevent 111");
  await tap("Private. Tap to view");
  await tap(/^Move to vault$/);
  await waitFor("Move to the vault?");
  picture("vault-ask");
  await tap(/^Move to vault$/);
  await tap(/^(Allow|Delete|ALLOW|DELETE|Move to trash)$/, 30); // The system's own confirmation.
  await waitFor(/Moved 1 screenshot|Describe the screenshot/, 30);
  await sleep(1500);
  const gone = before.split(/\s+/).filter((f) => f.includes("20260927") && !inGallery().includes(f));
  if (gone.length !== 1) throw new Error("the original is still in the gallery");
});

await step("opens the vault with the phone's PIN and puts the screenshot back", async () => {
  const count = inGallery().split(/\s+/).filter((f) => /\.(png|jpg)$/.test(f)).length;
  await tap(/^Vault$/);
  await sleep(1500);
  sh(`input text ${PIN}`);
  sh("input keyevent 66");
  await tap("Password", 20);
  await waitFor("Put back in gallery");
  await sleep(1200);
  picture("vault-open");
  await tap("Put back in gallery");
  await sleep(3000);
  const now = sh("find /sdcard/Pictures /sdcard/DCIM -name '*.png' -o -name '*.jpg' | wc -l").trim();
  if (Number(now) < count + 1) throw new Error(`expected ${count + 1} files, found ${now}`);
});

await step("settings and tidy up open", async () => {
  await tap(/^Library$/);
  for (let i = 0; i < 4; i++) sh("input swipe 500 700 500 1700 150");
  await sleep(500);
  await tap("Tidy up");
  await waitFor("Duplicates");
  picture("tidy");
  sh("input keyevent 4");
  await tap("Settings");
  await waitFor("Photo access");
  picture("settings");
  sh("input keyevent 4");
});

await step("the library on disk is unreadable without the key", async () => {
  const header = sh(`find /data/data/${APP} -name library.db -exec head -c 15 {} \\; | od -An -c`).replace(/\s+/g, "");
  if (!header) throw new Error("no database file found");
  if (header.startsWith("SQLiteformat")) throw new Error("the database is not encrypted");
  if (sh(`grep -rl marigold-lamp /data/data/${APP} 2>/dev/null || true`).trim()) throw new Error("found a password from a screenshot in plain text");
});

await step("remembers everything after being closed", async () => {
  sh(`am force-stop ${APP}`);
  const t = /TotalTime: (\d+)/.exec(sh(`am start -W -n ${APP}/.MainActivity`))?.[1];
  await waitFor(/\d+ screenshots/, 30);
  return `cold start ${t} ms`;
});

await step("app lock asks for the PIN, but not the moment it is turned on", async () => {
  await tap("Settings");
  await tap(/^App lock$/);
  await sleep(1500);
  sh(`input text ${PIN}`);
  sh("input keyevent 66");
  await sleep(1500);
  await waitFor("Hide in app switcher");
  sh(`am force-stop ${APP}`);
  sh(`am start -W -n ${APP}/.MainActivity`);
  await sleep(4000);
  if (screen().some((n) => /\d+ screenshots/.test(n.words))) throw new Error("the library was visible before unlocking");
  sh(`input text ${PIN}`);
  sh("input keyevent 66");
  await waitFor(/\d+ screenshots/, 30);
});

await step("no crashes in the system log", async () => {
  const log = sh("logcat -d");
  writeFileSync(path.join(out, "logcat.txt"), log);
  const crash = /FATAL EXCEPTION[\s\S]{0,1500}/.exec(log)?.[0];
  if (crash?.includes(APP)) throw new Error(crash);
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
