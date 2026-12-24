import { describe, expect, it, vi } from "vitest";
import { Library } from "@/db/library";
import { Indexer, type PhotoAccess, type Source } from "@/indexer/indexer";
import { fixtures } from "./fixtures";
import { openTestDb } from "./node-db";

function fakePhone(over: Partial<Source> = {}) {
  const photos = fixtures.map((f) => ({ id: f.id, uri: f.file, filename: f.file, width: f.width, height: f.height, takenAt: Date.parse(f.takenAt) }));
  const reads: string[] = [];
  const phone = { access: "all" as PhotoAccess };
  const source: Source = {
    access: async () => phone.access,
    list: async () => [...photos],
    read: async (id) => {
      reads.push(id);
      return fixtures.find((f) => f.id === id)!.raw;
    },
    ...over,
  };
  return { photos, reads, phone, source };
}

const setUp = async (source: Source) => {
  const library = new Library(await openTestDb());
  return { library, indexer: new Indexer(library, source) };
};

describe("indexer", () => {
  it("reads everything once, newest first", async () => {
    const { source, reads } = fakePhone();
    const { indexer } = await setUp(source);
    await indexer.sync();
    await indexer.sync();
    expect(indexer.getState()).toMatchObject({ total: 30, ready: 30, waiting: 0, running: false });
    expect(reads).toHaveLength(30);
    expect(reads[0]).toBe("meeting");
  });

  it("picks up new screenshots and drops deleted ones", async () => {
    const { source, photos, reads } = fakePhone();
    const { indexer } = await setUp(source);
    const last = photos.pop()!;
    await indexer.sync();
    photos.shift();
    photos.push(last);
    await indexer.sync();
    expect(indexer.getState()).toMatchObject({ total: 29, ready: 29 });
    expect(reads.at(-1)).toBe(last.id);
  });

  it("carries on where it stopped", async () => {
    const { source, reads } = fakePhone();
    const { indexer, library } = await setUp(source);
    const read = source.read;
    source.read = (id) => {
      if (reads.length === 8) indexer.stop();
      return read(id);
    };
    await indexer.sync();
    const partway = reads.length;
    expect(partway).toBeLessThan(12);
    expect(indexer.getState().ready).toBe(partway); // Everything read was also saved.
    await new Indexer(library, source).sync();
    expect(reads).toHaveLength(30);
  });

  it("shows the first result without waiting for the rest", async () => {
    const { source, reads } = fakePhone();
    const { indexer } = await setUp(source);
    const seen: number[] = [];
    const off = indexer.subscribe(() => indexer.getState().ready > 0 && seen.push(reads.length));
    await indexer.sync();
    off();
    expect(seen[0]).toBeLessThanOrEqual(4);
  });

  it("skips a broken picture without holding up the rest", async () => {
    const { source, reads } = fakePhone();
    const read = source.read;
    source.read = async (id) => {
      if (id === "otp") throw new Error("corrupt file");
      return read(id);
    };
    const { indexer } = await setUp(source);
    await indexer.sync();
    expect(indexer.getState()).toMatchObject({ ready: 29, unreadable: 1, waiting: 0 });
    expect(reads).toHaveLength(29);
  });

  it("does nothing while paused, and remembers that", async () => {
    const { source, reads } = fakePhone();
    const { indexer, library } = await setUp(source);
    await indexer.setPaused(true);
    await indexer.sync();
    expect(reads).toEqual([]);
    expect(indexer.getState().total).toBe(30);
    const next = new Indexer(library, source);
    await next.restore();
    expect(next.getState().paused).toBe(true);
  });

  it("keeps the library when photo access is switched off", async () => {
    const { source, phone } = fakePhone();
    const { indexer } = await setUp(source);
    await indexer.sync();
    phone.access = "none";
    await indexer.sync();
    expect(indexer.getState().total).toBe(30);
  });

  it("asks for every picture when only some were shared", async () => {
    const list = vi.fn(async () => []);
    const { source, phone } = fakePhone({ list });
    phone.access = "limited";
    await (await setUp(source)).indexer.sync();
    expect(list).toHaveBeenCalledWith({ everything: true, folders: [] });
  });

  it("does not run twice at once", async () => {
    const { source, reads } = fakePhone();
    const { indexer } = await setUp(source);
    await Promise.all([indexer.sync(), indexer.sync(), indexer.sync()]);
    expect(reads).toHaveLength(30);
  });
});
