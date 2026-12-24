import { describe, expect, it } from "vitest";
import { parseQuery } from "@/core/query";
import { EDITED_TITLE, Library } from "@/db/library";
import { migrate } from "@/db/schema";
import { fixtures, NOW, read, sampleLibrary } from "./fixtures";
import { openTestDb } from "./node-db";

const found = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => ({ assetId: `a${i + from}`, uri: `u${i + from}`, filename: "", width: 1, height: 2, takenAt: 1000 + i + from }));

describe("library", () => {
  it("adds each screenshot once and forgets deleted ones", async () => {
    const lib = new Library(await openTestDb());
    expect(await lib.addFound(found(250))).toBe(250);
    expect(await lib.addFound(found(251))).toBe(1);
    expect(await lib.hideMissing(new Set(found(200).map((f) => f.assetId)))).toBe(51);
    expect((await lib.progress()).total).toBe(200);
  });

  it("brings notes back when photo access returns, and forgets after a month", async () => {
    const { library, searcher } = await sampleLibrary();
    const all = await library.list();
    const present = all.map((x) => ({ assetId: x.assetId, uri: x.uri, filename: "", width: 1, height: 1, takenAt: x.takenAt }));
    await library.setNote(all[0]!.id, "ask about parking");
    const day = 86_400_000;

    await library.hideMissing(new Set(), 100 * day);
    expect(await library.list()).toEqual([]);
    expect(await library.categoryCounts()).toEqual([]);
    expect((await searcher.search(parseQuery("parking", NOW))).results).toEqual([]);

    await library.addFound(present);
    expect((await library.detail(all[0]!.id))!.note).toBe("ask about parking");
    expect((await searcher.search(parseQuery("parking", NOW))).results).toHaveLength(1);

    await library.hideMissing(new Set(), 100 * day);
    await library.hideMissing(new Set(), 131 * day);
    expect((await library.db.first<{ n: number }>("SELECT count(*) n FROM shots"))!.n).toBe(0);
  });

  it("reads newest first and gives up on a file that keeps failing", async () => {
    const lib = new Library(await openTestDb());
    await lib.addFound(found(3));
    expect((await lib.nextWaiting(2)).map((w) => w.assetId)).toEqual(["a2", "a1"]);
    const id = (await lib.nextWaiting(1))[0]!.id;
    for (let i = 0; i < 4; i++) await lib.startAttempt([id]);
    expect(await lib.progress()).toEqual({ total: 3, ready: 0, waiting: 2, unreadable: 1 });
    await lib.requeue("unreadable");
    expect((await lib.progress()).waiting).toBe(3);
  });

  it("pages without gaps or repeats, even when times are equal", async () => {
    const lib = new Library(await openTestDb());
    await lib.addFound(found(50).map((f) => ({ ...f, takenAt: 5 })));
    const seen: number[] = [];
    let after: { takenAt: number; id: number } | undefined;
    for (;;) {
      const page = await lib.list({}, 7, after);
      if (!page.length) break;
      seen.push(...page.map((p) => p.id));
      after = page.at(-1);
    }
    expect(seen).toHaveLength(50);
    expect(new Set(seen).size).toBe(50);
  });

  it("keeps what someone typed when a screenshot is read again", async () => {
    const { library, searcher } = await sampleLibrary();
    const shot = (await library.list()).find((x) => x.assetId === "sneakers")!;
    await library.setTitle(shot.id, "Birthday idea for Dev");
    await library.setCategory(shot.id, "other");
    await library.setNote(shot.id, "check discount in january");
    await library.addTag([shot.id], "#Gift Ideas");
    await library.removeTag(shot.id, "policy");

    const f = fixtures.find((x) => x.id === "sneakers")!;
    await library.saveRead([{ id: shot.id, hash: f.raw.hash, result: read(f) }]);

    const d = (await library.detail(shot.id))!;
    expect([d.title, d.category, d.note]).toEqual(["Birthday idea for Dev", "other", "check discount in january"]);
    expect(d.tags.map((t) => t.tag)).toContain("gift ideas");
    expect(d.tags.map((t) => t.tag)).not.toContain("policy");
    expect(EDITED_TITLE).toBe(1);
    for (const q of ["birthday idea", "january", "gift"]) expect((await searcher.search(parseQuery(q, NOW))).results[0]!.shot.assetId).toBe("sneakers");
  });

  it("removes deleted screenshots from search", async () => {
    const { library, searcher } = await sampleLibrary();
    const id = (await searcher.search(parseQuery("laptop", NOW))).results[0]!.shot.id;
    await library.forget([id]);
    expect((await searcher.search(parseQuery("nimbus", NOW))).results).toEqual([]);
    expect(await library.detail(id)).toBeNull();
  });

  it("handles collections", async () => {
    const { library } = await sampleLibrary();
    const [a, b] = await library.list();
    const c = await library.createCollection(" Goa ");
    await library.addToCollection(c, [a!.id, b!.id, a!.id]);
    expect((await library.collections())[0]).toMatchObject({ name: "Goa", count: 2 });
    expect(await library.list({ collectionId: c })).toHaveLength(2);
    await library.deleteCollection(c);
    expect(await library.collections()).toEqual([]);
    expect((await library.progress()).total).toBe(fixtures.length);
  });

  it("suggests what to clean up, but not things kept on purpose", async () => {
    const { library } = await sampleLibrary();
    const now = NOW.getTime();
    expect((await library.duplicates()).map((g) => g.map((x) => x.assetId))).toEqual([["boarding-pass-again", "boarding-pass"]]);
    expect(await library.clutter(now)).toBe(2);
    const [otp] = await library.oldCodes(now);
    expect(otp!.assetId).toBe("otp");
    await library.setFavourite([otp!.id], true);
    expect(await library.oldCodes(now)).toEqual([]);
  });

  it("does not lose a tap made while the indexer is writing", async () => {
    const { db, library } = await sampleLibrary();
    const id = (await library.list())[0]!.id;
    const failing = db.tx(async (t) => {
      await t.run("UPDATE shots SET title = 'half done' WHERE id = ?", id);
      await new Promise((r) => setTimeout(r, 5));
      throw new Error("indexer crashed");
    });
    const tap = library.setFavourite([id], true);
    await expect(failing).rejects.toThrow();
    await tap;
    const d = (await library.detail(id))!;
    expect(d.favourite).toBe(true);
    expect(d.title).not.toBe("half done");
  });

  it("can run migrations twice", async () => {
    const db = await openTestDb();
    await migrate(db);
    expect((await db.first<{ user_version: number }>("PRAGMA user_version"))!.user_version).toBe(2);
  });
});
