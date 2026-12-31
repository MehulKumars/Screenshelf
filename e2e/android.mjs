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

/** Everything on screen that has words, with where to tap it. Compressed means without what TalkBack cannot reach either. */
function screen() {
  let xml = "";
  try {
    sh("uiautomator dump --compressed /sdcard/ui.xml >/dev/null 2>&1");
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
/** What is in front, by the focused window and by who owns what is on screen. Either alone is sometimes out of date. */
function front() {
  const focus = (sh("dumpsys window").match(/mCurrentFocus=.*/g) ?? []).join(" ");
  sh("rm -f /sdcard/front.xml; uiautomator dump --compressed /sdcard/front.xml >/dev/null 2>&1 || true");
  const owner = /package="([^"]+)"/.exec(sh("cat /sdcard/front.xml 2>/dev/null || true"))?.[1] ?? "unknown";
  return { prompt: /Biometric|Credential|AuthContainer/i.test(focus) || /^com\.android\.(systemui|settings)$/.test(owner), seen: `${focus} ${owner}` };
}
/** Answers the phone's own unlock screen, once it is really there. */
async function enterPin() {
  const end = Date.now() + 25_000;
  for (let now = front(); !now.prompt; now = front()) {
    if (Date.now() > end) throw new Error(`the unlock prompt did not appear: ${now.seen}`);
    await sleep(300);
  }
  await sleep(900);
  sh(`input text ${PIN}`);
  sh("input keyevent 66");
  await sleep(1200);
  for (let now = front(); now.prompt; now = front()) {
    if (Date.now() > end + 20_000) throw new Error(`the unlock prompt did not close: ${now.seen}`);
    await sleep(300);
  }
  await sleep(900);
}
/** Back out of whatever is open until the main screen shows. */
async function goHome() {
  for (let i = 0; i < 6 && !screen().some((n) => /^All screenshots$/.test(n.words)); i++) {
    sh("input keyevent 4");
    await sleep(800);
  }
}
/** White clock on a white screen is unreadable, and so is the reverse. Collected along the way and judged at the end. */
const clocks = [];
function clockIs(wanted, where) {
  const flags = new RegExp(`Window #\\d+ Window\\{\\S+ u0 ${APP}/[^]*?apr=([^\\n]*)`).exec(sh("dumpsys window windows"))?.[1];
  clocks.push({ where, wanted, is: flags?.includes("LIGHT_STATUS_BARS") ? "dark" : "light" });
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

const FIELD = "Search your screenshots";

async function search(text, expected) {
  const clear = screen().find((n) => n.words === "Clear");
  if (clear) sh(`input tap ${clear.x} ${clear.y}`);
  await tap(FIELD);
  sh(`input text '${text.replace(/ /g, "%s")}'`);
  await waitFor(expected, 12);
}
async function leaveSearch() {
  for (let i = 0; i < 4 && screen().some((n) => /^(Clear|Close search)$/.test(n.words)); i++) {
    sh("input keyevent 4");
    await sleep(700);
  }
}

/** Prints what the app logged, because that is the only way to see why it died on a machine we cannot touch. */
function whatHappened() {
  const log = sh("logcat -d -v brief");
  writeFileSync(path.join(out, "logcat.txt"), log);
  const lines = log.split("\n").filter((l) => /AndroidRuntime|ReactNative|DEBUG|libc |Fatal signal|SoLoader|linker|expo|Expo|screenshelf|ActivityTaskManager: .*(Displayed|Force)|am_crash|am_proc_died/i.test(l) && !/BackupManager|PackageManager|artd|dex2oat/.test(l));
  console.log("---- app log ----\n" + lines.slice(0, 160).map((l) => l.slice(0, 400)).join("\n") + "\n---- end ----");
}

// --- Set up ----------------------------------------------------------------------------------------------------

// Just after it starts, an emulator can drop its connection for a few seconds. Wait for it, for two minutes at most.
for (const giveUp = Date.now() + 120_000; ; await sleep(2000)) {
  try {
    adb("root");
    break;
  } catch (error) {
    if (Date.now() > giveUp) throw error;
    console.log(`The phone is not ready yet: ${String(error.stderr).trim()}`);
  }
}
adb("wait-for-device");
for (const s of ["window_animation_scale", "transition_animation_scale", "animator_duration_scale"]) sh(`settings put global ${s} 0`);
sh("settings put global hide_error_dialogs 1"); // A slow launcher on a busy machine should not cover the app.
// Leftovers from an earlier try on the same phone. On a fresh one there are none, and these do nothing.
for (const [cmd, ...args] of [["uninstall", APP], ["shell", `locksettings clear --old ${PIN}`], ["shell", "rm -rf /sdcard/Pictures/* /sdcard/DCIM/*"]]) {
  try {
    adb(cmd, ...args);
  } catch {
    // Nothing to clear.
  }
}
sh(`locksettings set-pin ${PIN}`);
sh(`mkdir -p ${FOLDER}`);
const files = readdirSync(images);
for (const f of files) adb("push", path.join(images, f), `${FOLDER}/${f}`);
sh("content call --uri content://media/ --method scan_volume --arg external_primary");
await sleep(3000);
adb("install", "-r", process.argv[2]);
sh(`pm grant ${APP} android.permission.READ_MEDIA_IMAGES`);
sh(`cmd locale set-app-locales ${APP} --locales en-IN`); // India turns Hindi reading on by default.
sh("setprop log.tag.ScreenshotReader DEBUG");
sh("logcat -c");
const inGallery = () => sh(`ls ${FOLDER} /sdcard/Pictures /sdcard/DCIM 2>/dev/null`);

// --- The test --------------------------------------------------------------------------------------------------

await step("opens to the welcome screen", async () => {
  const t = /TotalTime: (\d+)/.exec(sh(`am start -W -n ${APP}/.MainActivity`))?.[1];
  await waitFor("Allow photo access", 60);
  picture("welcome");
  clockIs("light", "welcome");
  return `cold start ${t} ms`;
});
if (!results[0].ok) {
  whatHappened();
  process.exit(1); // Nothing after this can work.
}

await step(`finds and reads all ${files.length} screenshots`, async () => {
  await tap("Allow photo access");
  const t = Date.now();
  const end = t + 600_000;
  while (!screen().some((n) => n.words === `${files.length} screenshots`)) {
    if (Date.now() > end) throw new Error(`still reading after ten minutes: ${screen().map((n) => n.words).join(" / ").slice(0, 300)}`);
    await sleep(700);
  }
  await sleep(800);
  picture("wall");
  clockIs("dark", "library");
  const took = Date.now() - t;
  const lines = sh("logcat -d -s ScreenshotReader:D -v raw").split("\n").filter((l) => l.includes("latin="));
  const sum = (k) => Math.round(lines.reduce((n, l) => n + Number(new RegExp(` ${k}=(\\d+)`).exec(l)?.[1] ?? 0), 0) / Math.max(lines.length, 1));
  console.log(lines.map((l) => `      ${l}`).join("\n"));
  return `about ${(took / files.length).toFixed(0)} ms each on this emulator (${["open", "latin", "hindi", "labels", "rest"].map((k) => `${k} ${sum(k)}`).join(", ")})`;
});

await step("dates come from the filenames", async () => void (await waitFor(/Yesterday|Earlier in|December/)));

if (!results.at(-2).ok) {
  whatHappened();
  process.exit(1); // Every other check needs the text.
}

await step("reads Hindi", async () => {
  for (let i = 0; i < 4; i++) {
    const hit = screen().find((n) => /[\u0900-\u097F]{3,}/.test(n.words));
    if (hit) return hit.words.slice(0, 60);
    swipeUp();
    await sleep(900);
  }
  throw new Error("no Hindi title on the wall");
});

await step("scrolls", async () => {
  sh(`dumpsys gfxinfo ${APP} reset`);
  for (let i = 0; i < 6; i++) sh(`input swipe 500 ${i % 2 ? 700 : 1700} 500 ${i % 2 ? 1700 : 700} 160`);
  await sleep(600);
  const g = sh(`dumpsys gfxinfo ${APP}`);
  return ["Janky frames", "50th percentile", "90th percentile", "99th percentile"].map((k) => new RegExp(`${k}: [^\\n]*`).exec(g)?.[0]).join(", ") + " (software rendering, so real phones do better)";
});

for (const [text, expected] of [
  ["shoes", "Court Low Sneakers"], ["paisa", "Sharma Medical"], ["sneekers", "Showing sneakers"], ["1250", "Sharma Medical"], ["flight", "Boarding pass"],
  ["blood report", "Complete blood count"], ["rent a house", "2 BHK apartment"], ["wifi password", /, private$/], ["zebra", "No match"],
]) {
  await step(`search: ${text}`, async () => {
    await search(text, expected);
    if (["shoes", "paisa"].includes(text)) {
      await sleep(700);
      picture(`search-${text}`);
    }
  });
}

await step("opens a screenshot and finds the address on it", async () => {
  await search("electricity", /Matched: .*electricity/i);
  await tap(/Matched: .*electricity/i);
  await waitFor("Copy text");
  await sleep(900);
  picture("viewer");
  clockIs("light", "viewer"); // Always dark.
  await tap(/\. Details$/);
  await waitFor("help@yamunapower");
  await sleep(500);
  picture("details");
  if (!screen().some((n) => /\| Title$/.test(n.words) && n.h > 0)) throw new Error("the details did not open at their top");
  // Pulling down on the text itself closes the details, not only the small grip above them.
  sh("input swipe 500 1300 500 2000 180");
  await sleep(900);
  if (screen().some((n) => fits(n, "help@yamunapower"))) throw new Error("pulling the details down did not close them");
  sh("input keyevent 4");
  await sleep(900);
});

await step("moves a screenshot into the vault", async () => {
  const before = inGallery();
  await search("wifi password", /, private$/);
  await tap(/, private$/);
  await waitFor("Show private screenshot");
  await sleep(700);
  await tap(/^Vault$/);
  await waitFor("Lock this away?");
  await sleep(500);
  picture("vault-ask");
  await tap(/^Move to vault$/);
  await tap(/^(Allow|Delete|ALLOW|DELETE|Move to trash)$/, 30); // The system's own confirmation.
  await sleep(4000);
  const gone = before.split(/\s+/).filter((f) => f.includes("20260927") && !inGallery().includes(f));
  if (gone.length !== 1) throw new Error("the original is still in the gallery");
});

await step("opens the vault with the phone's PIN and puts the screenshot back", async () => {
  await leaveSearch();
  const count = Number(sh("find /sdcard/Pictures /sdcard/DCIM -name '*.png' -o -name '*.jpg' | wc -l").trim());
  await tap(/^Shelf$/);
  await sleep(1200);
  picture("shelf");
  clockIs("dark", "shelf, after the viewer closed");
  for (let i = 0; i < 8 && !screen().some((n) => n.words.startsWith("Vault.")); i++) {
    swipeUp();
    await sleep(500);
  }
  swipeUp(); // Clear of the dock.
  await sleep(700);
  await tap(/^Vault\./);
  await enterPin();
  await tap(/^Password/, 20);
  await waitFor("Put back in gallery");
  await sleep(1200);
  picture("vault-open");
  await tap("Put back in gallery");
  await sleep(3000);
  const now = Number(sh("find /sdcard/Pictures /sdcard/DCIM -name '*.png' -o -name '*.jpg' | wc -l").trim());
  if (now !== count + 1) throw new Error(`expected ${count + 1} files, found ${now}`);
  sh("input keyevent 4");
  await sleep(800);
  // Back in the app as well, on its own day and still covered, not only in the gallery.
  await goHome();
  await tap(/^All screenshots$/);
  await search("wifi password", /./);
  await waitFor(/27 September.*, private$/, 45); // It has to be read again first.
  await leaveSearch();
});

await step("tidy up and settings open", async () => {
  await goHome();
  await tap(/^Shelf$/);
  for (let i = 0; i < 8 && !screen().some((n) => n.words.startsWith("Tidy up.")); i++) {
    swipeUp();
    await sleep(500);
  }
  swipeUp();
  await sleep(700);
  await tap(/^Tidy up\./);
  await waitFor("Duplicates");
  await sleep(600);
  picture("tidy");
  sh("input keyevent 4");
  await sleep(700);
  for (let i = 0; i < 8; i++) sh("input swipe 500 700 500 1900 120");
  await sleep(700);
  await tap(/^Settings$/);
  await waitFor("Photo access");
  picture("settings");
  await waitFor("All 30 read", 5); // Including the one that went into the vault and came back.
});

await step("app lock does not lock the moment it is turned on", async () => {
  for (let i = 0; i < 4 && !screen().some((n) => n.words === "App lock"); i++) {
    swipeUp();
    await sleep(500);
  }
  const row = screen().filter((n) => n.words === "App lock").sort((a, b) => b.x - a.x)[0];
  if (!row) throw new Error("settings did not open");
  sh(`input tap ${row.x} ${row.y}`);
  await enterPin();
  await waitFor("Hide in app switcher");
});

await step("the clock is readable on every screen", async () => {
  const wrong = clocks.filter((c) => c.is !== c.wanted);
  if (wrong.length || clocks.length < 4) throw new Error(JSON.stringify(clocks));
});

await step("the library on disk is unreadable without the key", async () => {
  const header = sh(`find /data/data/${APP} -name library.db -exec head -c 15 {} \\; | od -An -c`).replace(/\s+/g, "");
  if (!header) throw new Error("no database file found");
  if (header.startsWith("SQLiteformat")) throw new Error("the database is not encrypted");
  if (sh(`grep -rl marigold-lamp /data/data/${APP} 2>/dev/null || true`).trim()) throw new Error("found a password from a screenshot in plain text");
});

await step("asks for the PIN after a restart, then remembers everything", async () => {
  sh(`am force-stop ${APP}`);
  await sleep(1500); // Android finishes closing it in its own time, and can close a copy started too soon along with it.
  const from = sh("date '+%m-%d %H:%M:%S.000'").trim();
  const t = /TotalTime: (\d+)/.exec(sh(`am start -W -n ${APP}/.MainActivity`))?.[1];
  await sleep(4000);
  if (screen().some((n) => /\d+ screenshots/.test(n.words))) throw new Error("the library was visible before unlocking");
  await enterPin().catch((e) => {
    const why = sh(`logcat -d -v time -t '${from}'`).split("\n").filter((l) => /screenshelf/i.test(l) && /Activity|am_|wm_|Process|DEBUG|AndroidRuntime|ReactNative|killing|died/i.test(l));
    throw new Error(`${e.message}\n${why.slice(0, 40).map((l) => `      ${l.slice(0, 260)}`).join("\n")}`);
  });
  await waitFor(/\d+ screenshots/, 30);
  return `cold start ${t} ms`;
});

await step("no crashes in the system log", async () => {
  const log = sh("logcat -d");
  const crashes = [...log.matchAll(/(?:FATAL EXCEPTION|Fatal signal)[\s\S]{0,900}/g)].map((m) => m[0]).filter((x) => x.includes(APP));
  if (crashes.length) throw new Error(crashes[0]);
});

const failed = results.filter((r) => !r.ok);
if (failed.length) whatHappened();
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
