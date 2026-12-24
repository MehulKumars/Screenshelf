import { expect, it } from "vitest";
import { parseQuery } from "@/core/query";
import { understand } from "@/core/understand";
import { Library } from "@/db/library";
import { Searcher } from "@/db/search";
import data from "../src/core/data/related";
import { NOW } from "./fixtures";
import { openTestDb } from "./node-db";

/** A repeatable random number generator, so every run measures the same library. */
function random(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

it("stays quick with 10,000 screenshots", { timeout: 240_000 }, async () => {
  const words = data.WORDS.split(" ");
  const rnd = random(7);
  // Real text reuses a few words constantly and most words rarely.
  const word = () => words[Math.floor(words.length * rnd() ** 3)]!;
  const lib = new Library(await openTestDb());
  const N = 10_000;
  await lib.addFound(Array.from({ length: N }, (_, i) => ({ assetId: `a${i}`, uri: "", filename: "", width: 1080, height: 2400, takenAt: NOW.getTime() - i * 3_600_000 })));

  let understanding = 0;
  let saving = 0;
  for (;;) {
    const batch = await lib.nextWaiting(100);
    if (!batch.length) break;
    const t0 = performance.now();
    const read = batch.map((b) => ({
      id: b.id,
      hash: Array.from({ length: 16 }, () => Math.floor(rnd() * 16).toString(16)).join(""),
      result: understand({
        raw: { hash: "", grid: "", labels: [], lines: Array.from({ length: 40 }, (_, y) => ({ t: Array.from({ length: 5 }, word).join(" "), x: 0.05, y: 0.08 + y * 0.022, w: 0.9, h: 0.015 })) },
        width: 1080, height: 2400, filename: "",
      }),
    }));
    const t1 = performance.now();
    await lib.saveRead(read);
    understanding += t1 - t0;
    saving += performance.now() - t1;
  }

  const searcher = new Searcher(lib.db);
  const times: [string, number][] = [];
  await searcher.search(parseQuery("warm up", NOW));
  for (const q of ["flight", "shoes to buy", "electricity bill last month", "recipe", "pasword reset", "train ticket to mumbai", "e", "doctor appointment report", "xqzzyv"]) {
    const t0 = performance.now();
    await searcher.search(parseQuery(q, NOW));
    times.push([q, performance.now() - t0]);
  }
  const t0 = performance.now();
  await lib.duplicates();
  const duplicates = performance.now() - t0;

  const t1 = performance.now();
  const rows = await lib.list({}, 200_000);
  const everything = performance.now() - t1;
  expect(rows).toHaveLength(N);

  console.log(`load all ${N} rows ${everything.toFixed(0)} ms`);
  console.log(`understand ${(understanding / N).toFixed(2)} ms each, save ${(saving / N).toFixed(2)} ms each, duplicates ${duplicates.toFixed(0)} ms`);
  console.log(times.map(([q, t]) => `${t.toFixed(0).padStart(4)} ms  ${q}`).join("\n"));
  for (const [q, t] of times) expect(t, q).toBeLessThan(400);
});
