import screens from "../e2e/fixtures/screens.json";
import type { RawAnalysis, Understanding } from "@/core/types";
import { understand } from "@/core/understand";
import { Library } from "@/db/library";
import { Searcher } from "@/db/search";
import { openTestDb } from "./node-db";

export const NOW = new Date("2026-12-24T12:00:00+05:30");

export interface Fixture {
  id: string;
  file: string;
  width: number;
  height: number;
  takenAt: string;
  raw: RawAnalysis;
}

export const fixtures = screens as unknown as Fixture[];

export function read(f: Fixture): Understanding {
  return understand({ raw: f.raw, width: f.width, height: f.height, filename: f.file });
}

/** A library holding all the sample screenshots, already read. */
export async function sampleLibrary() {
  const db = await openTestDb();
  const library = new Library(db);
  await library.addFound(
    fixtures.map((f) => ({ assetId: f.id, uri: `file:///${f.file}`, filename: f.file, width: f.width, height: f.height, takenAt: Date.parse(f.takenAt) })),
  );
  const byAsset = new Map(fixtures.map((f) => [f.id, f]));
  const waiting = await library.nextWaiting(100);
  await library.saveRead(waiting.map((w) => ({ id: w.id, hash: byAsset.get(w.assetId)!.raw.hash, result: read(byAsset.get(w.assetId)!) })));
  return { db, library, searcher: new Searcher(db) };
}
