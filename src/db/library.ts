import { category } from "@/core/categories";
import { groupSame, lookalikes } from "@/core/similar";
import { normalize, plainNumbers } from "@/core/text";
import type { CategoryId, Entity, OcrLine, SensitiveKind, Understanding } from "@/core/types";
import type { Db, Param, Tx } from "./driver";

/** Raise this when `understand` improves, and existing screenshots are re-read in the background. */
export const ENGINE_VERSION = 1;

/** Give up after this many crashes or failures so one bad file cannot block the queue. */
const MAX_ATTEMPTS = 3;

/** How long notes and tags outlive a screenshot that vanished from the phone. */
const KEEP_AWAY_MS = 30 * 86_400_000;

export const EDITED_TITLE = 1;
export const EDITED_CATEGORY = 2;

export interface FoundShot {
  assetId: string;
  uri: string;
  filename: string;
  width: number;
  height: number;
  takenAt: number;
}

export interface Shot {
  id: number;
  assetId: string;
  uri: string;
  width: number;
  height: number;
  takenAt: number;
  ready: boolean;
  title: string;
  category: CategoryId;
  app: string | null;
  favourite: boolean;
  sensitive: SensitiveKind | null;
  tint: string;
}

export interface ShotDetail extends Shot {
  filename: string;
  note: string;
  text: string;
  lines: OcrLine[];
  tags: { tag: string; byHand: boolean }[];
  entities: Entity[];
  collectionIds: number[];
}

export interface Collection {
  id: number;
  name: string;
  /** Set when the collection is a saved search that fills itself. */
  query: string | null;
  count: number;
  /** Its newest few, for the card. */
  covers: Shot[];
}

/** What someone added or corrected by hand, which reading the screenshot again would not bring back. */
export interface Kept {
  title?: string;
  category?: CategoryId;
  note?: string;
  favourite?: boolean;
  sensitive?: SensitiveKind | null;
  /** 1 for a tag added by hand, -1 for one taken off. */
  tags?: [tag: string, origin: number][];
  collectionIds?: number[];
}

export interface ListFilter {
  category?: CategoryId;
  favourite?: boolean;
  collectionId?: number;
  tag?: string;
}

export interface Cursor {
  takenAt: number;
  id: number;
}

export interface ShotRow {
  id: number;
  asset_id: string;
  uri: string;
  width: number;
  height: number;
  taken_at: number;
  status: number;
  title: string;
  category: CategoryId;
  app: string | null;
  favourite: number;
  sensitive: SensitiveKind | null;
  tint: string;
}

export const SHOT_COLUMNS = "s.id, s.asset_id, s.uri, s.width, s.height, s.taken_at, s.status, s.title, s.category, s.app, s.favourite, s.sensitive, s.tint";

export function toShot(r: ShotRow): Shot {
  return {
    id: r.id, assetId: r.asset_id, uri: r.uri, width: r.width, height: r.height, takenAt: r.taken_at, ready: r.status === 1,
    title: r.title, category: r.category, app: r.app, favourite: r.favourite === 1, sensitive: r.sensitive, tint: r.tint,
  };
}

const marks = (n: number) => Array(n).fill("?").join(",");

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Everything the app does with stored screenshots, apart from searching them. */
export class Library {
  constructor(readonly db: Db) {}

  // --- Finding and reading -------------------------------------------------------------------------------------

  /** Records screenshots found on the phone. Safe to call repeatedly with the same ones. */
  async addFound(found: FoundShot[]): Promise<number> {
    let added = 0;
    for (const part of chunk(found, 100)) {
      added += await this.db.tx(async (t) => {
        const before = (await t.first<{ n: number }>("SELECT count(*) n FROM shots"))!.n;
        await t.run(
          `INSERT INTO shots (asset_id, uri, filename, width, height, taken_at) VALUES ${part.map(() => "(?,?,?,?,?,?)").join(",")}
           ON CONFLICT (asset_id) DO UPDATE SET uri = excluded.uri, filename = excluded.filename, away_at = NULL`,
          ...part.flatMap((f): Param[] => [f.assetId, f.uri, f.filename, f.width, f.height, f.takenAt]),
        );
        return (await t.first<{ n: number }>("SELECT count(*) n FROM shots"))!.n - before;
      });
    }
    return added;
  }

  /**
   * Hides screenshots that are no longer on the phone, and forgets them a month later. The delay matters because
   * "gone" can also mean photo access was switched off or a memory card was taken out, and notes and tags would be lost.
   */
  async hideMissing(present: Set<string>, now = Date.now()): Promise<number> {
    const known = await this.db.all<{ id: number; asset_id: string }>("SELECT id, asset_id FROM shots WHERE away_at IS NULL");
    const gone = known.filter((k) => !present.has(k.asset_id)).map((k) => k.id);
    for (const part of chunk(gone, 400)) await this.db.run(`UPDATE shots SET away_at = ? WHERE id IN (${marks(part.length)})`, now, ...part);
    const expired = await this.db.all<{ id: number }>("SELECT id FROM shots WHERE away_at < ?", now - KEEP_AWAY_MS);
    await this.forget(expired.map((e) => e.id));
    return gone.length;
  }

  async forget(ids: number[]): Promise<void> {
    for (const part of chunk(ids, 400)) {
      await this.db.tx(async (t) => {
        await t.run(`DELETE FROM shots_fts WHERE rowid IN (${marks(part.length)})`, ...part);
        await t.run(`DELETE FROM shots WHERE id IN (${marks(part.length)})`, ...part);
      });
    }
  }

  async kept(id: number): Promise<Kept> {
    const [s, tags, collections] = await Promise.all([
      this.db.first<{ title: string; category: CategoryId; note: string; favourite: number; sensitive: SensitiveKind | null; edited: number }>("SELECT title, category, note, favourite, sensitive, edited FROM shots WHERE id = ?", id),
      this.db.all<{ tag: string; origin: number }>("SELECT tag, origin FROM shot_tags WHERE shot_id = ? AND origin <> 0", id),
      this.db.all<{ id: number }>("SELECT collection_id id FROM collection_shots WHERE shot_id = ?", id),
    ]);
    if (!s) return {};
    return {
      ...(s.edited & EDITED_TITLE ? { title: s.title } : {}), ...(s.edited & EDITED_CATEGORY ? { category: s.category } : {}),
      note: s.note, favourite: s.favourite === 1, sensitive: s.sensitive, tags: tags.map((t) => [t.tag, t.origin]), collectionIds: collections.map((c) => c.id),
    };
  }

  /**
   * Adds a screenshot that has been here before, with what was added to it by hand. It is still read again. What made it
   * private is set at once, so it is not shown uncovered while it waits.
   */
  async takeBack(f: FoundShot, kept: Kept): Promise<void> {
    await this.addFound([f]); // The phone may already have told us about it, with the date it was saved instead of its own.
    await this.db.tx(async (t) => {
      const { id } = (await t.first<{ id: number }>("SELECT id FROM shots WHERE asset_id = ?", f.assetId))!;
      const edited = (kept.title === undefined ? 0 : EDITED_TITLE) | (kept.category === undefined ? 0 : EDITED_CATEGORY);
      await t.run(
        "UPDATE shots SET taken_at = ?, title = coalesce(?, title), category = coalesce(?, category), edited = edited | ?, note = ?, favourite = ?, sensitive = coalesce(sensitive, ?) WHERE id = ?",
        f.takenAt, kept.title ?? null, kept.category ?? null, edited, kept.note ?? "", kept.favourite ? 1 : 0, kept.sensitive ?? null, id,
      );
      for (const [tag, origin] of kept.tags ?? []) await t.run("INSERT INTO shot_tags (shot_id, tag, origin) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET origin = excluded.origin", id, tag, origin);
      // A collection may have been deleted in the meantime.
      for (const c of kept.collectionIds ?? []) await t.run("INSERT OR IGNORE INTO collection_shots (collection_id, shot_id) SELECT id, ? FROM collections WHERE id = ?", id, c);
      await reindex(t, id);
    });
  }

  /** Next screenshots to read, newest first because those are the ones people look for. */
  async nextWaiting(limit: number): Promise<(FoundShot & { id: number })[]> {
    return this.db.all(
      "SELECT id, asset_id AS assetId, uri, filename, width, height, taken_at AS takenAt FROM shots WHERE status = 0 AND away_at IS NULL ORDER BY taken_at DESC LIMIT ?",
      limit,
    );
  }

  /** Counted before reading starts, so a screenshot that crashes the app is skipped after a few tries. */
  async startAttempt(ids: number[]): Promise<void> {
    await this.db.run(
      `UPDATE shots SET attempts = attempts + 1, status = CASE WHEN attempts >= ${MAX_ATTEMPTS} THEN 2 ELSE status END WHERE id IN (${marks(ids.length)})`,
      ...ids,
    );
  }

  async saveRead(items: { id: number; hash: string; result: Understanding }[]): Promise<void> {
    if (!items.length) return;
    await this.db.tx(async (t) => {
      for (const { id, hash, result: u } of items) {
        const r = await t.run(
          `UPDATE shots SET status = 1, attempts = 0, engine = ?, hash = ?, app = ?, sensitive = ?, has_link = ?, tint = ?,
             title = CASE WHEN edited & ${EDITED_TITLE} THEN title ELSE ? END,
             category = CASE WHEN edited & ${EDITED_CATEGORY} THEN category ELSE ? END
           WHERE id = ?`,
          ENGINE_VERSION, hash, u.app, u.sensitive, u.entities.some((e) => e.kind === "link") ? 1 : 0, u.tint, u.title, u.category, id,
        );
        if (!r.changes) continue; // Deleted while it was being read.
        await t.run("INSERT OR REPLACE INTO texts (shot_id, body, lines) VALUES (?, ?, ?)", id, u.text, packLines(u.lines));
        await t.run("DELETE FROM shot_tags WHERE shot_id = ? AND origin = 0", id);
        for (const tag of u.tags) await t.run("INSERT OR IGNORE INTO shot_tags (shot_id, tag, origin) VALUES (?, ?, 0)", id, tag);
        await t.run("DELETE FROM entities WHERE shot_id = ?", id);
        for (const e of u.entities) await t.run("INSERT INTO entities (shot_id, kind, value) VALUES (?, ?, ?)", id, e.kind, e.value);
        await reindex(t, id);
      }
    });
  }

  async markUnreadable(id: number): Promise<void> {
    await this.db.run(`UPDATE shots SET status = CASE WHEN attempts >= ${MAX_ATTEMPTS} THEN 2 ELSE 0 END WHERE id = ?`, id);
  }

  /** Puts screenshots back in the queue: ones read by an older version, or all of them. */
  async requeue(which: "outdated" | "unreadable" | "all"): Promise<number> {
    const where = which === "all" ? "1" : which === "unreadable" ? "status = 2" : `status = 1 AND engine < ${ENGINE_VERSION}`;
    return (await this.db.run(`UPDATE shots SET status = 0, attempts = 0 WHERE ${where}`)).changes;
  }

  async progress(): Promise<{ total: number; ready: number; waiting: number; unreadable: number }> {
    const r = (await this.db.first<{ total: number; ready: number | null; waiting: number | null; unreadable: number | null }>(
      "SELECT count(*) total, sum(status = 1) ready, sum(status = 0) waiting, sum(status = 2) unreadable FROM shots WHERE away_at IS NULL",
    ))!;
    return { total: r.total, ready: r.ready ?? 0, waiting: r.waiting ?? 0, unreadable: r.unreadable ?? 0 };
  }

  // --- Browsing ------------------------------------------------------------------------------------------------

  async list(filter: ListFilter = {}, limit = 90, after?: Cursor): Promise<Shot[]> {
    const where = ["s.away_at IS NULL"];
    const params: Param[] = [];
    if (filter.category) {
      where.push("s.category = ?", "s.status = 1");
      params.push(filter.category);
    }
    if (filter.favourite) where.push("s.favourite = 1");
    if (filter.collectionId) {
      where.push("s.id IN (SELECT shot_id FROM collection_shots WHERE collection_id = ?)");
      params.push(filter.collectionId);
    }
    if (filter.tag) {
      where.push("s.id IN (SELECT shot_id FROM shot_tags WHERE tag = ? AND origin >= 0)");
      params.push(filter.tag);
    }
    if (after) {
      where.push("(s.taken_at, s.id) < (?, ?)");
      params.push(after.takenAt, after.id);
    }
    const rows = await this.db.all<ShotRow>(
      `SELECT ${SHOT_COLUMNS} FROM shots s WHERE ${where.join(" AND ")} ORDER BY s.taken_at DESC, s.id DESC LIMIT ?`,
      ...params, limit,
    );
    return rows.map(toShot);
  }

  async byIds(ids: number[]): Promise<Shot[]> {
    if (!ids.length) return [];
    const rows = await this.db.all<ShotRow>(`SELECT ${SHOT_COLUMNS} FROM shots s WHERE s.id IN (${marks(ids.length)})`, ...ids);
    const byId = new Map(rows.map((r) => [r.id, toShot(r)]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  async categoryCounts(): Promise<{ category: CategoryId; count: number }[]> {
    return this.db.all("SELECT category, count(*) count FROM shots WHERE status = 1 AND away_at IS NULL GROUP BY category ORDER BY count DESC");
  }

  async detail(id: number): Promise<ShotDetail | null> {
    const row = await this.db.first<ShotRow & { filename: string; note: string; body: string | null; lines: string | null }>(
      `SELECT ${SHOT_COLUMNS}, s.filename, s.note, t.body, t.lines FROM shots s LEFT JOIN texts t ON t.shot_id = s.id WHERE s.id = ?`, id,
    );
    if (!row) return null;
    const [tags, entities, collections] = await Promise.all([
      this.db.all<{ tag: string; origin: number }>("SELECT tag, origin FROM shot_tags WHERE shot_id = ? AND origin >= 0 ORDER BY origin DESC, tag", id),
      this.db.all<Entity>("SELECT kind, value FROM entities WHERE shot_id = ?", id),
      this.db.all<{ collection_id: number }>("SELECT collection_id FROM collection_shots WHERE shot_id = ?", id),
    ]);
    return {
      ...toShot(row), filename: row.filename, note: row.note, text: row.body ?? "", lines: unpackLines(row.lines),
      tags: tags.map((t) => ({ tag: t.tag, byHand: t.origin === 1 })), entities, collectionIds: collections.map((c) => c.collection_id),
    };
  }

  async linesFor(ids: number[]): Promise<Map<number, OcrLine[]>> {
    if (!ids.length) return new Map();
    const rows = await this.db.all<{ shot_id: number; lines: string }>(`SELECT shot_id, lines FROM texts WHERE shot_id IN (${marks(ids.length)})`, ...ids);
    return new Map(rows.map((r) => [r.shot_id, unpackLines(r.lines)]));
  }

  // --- Editing -------------------------------------------------------------------------------------------------

  setTitle(id: number, title: string) {
    return this.edit(id, `title = ?, edited = edited | ${EDITED_TITLE}`, title.trim());
  }
  setCategory(id: number, value: CategoryId) {
    return this.edit(id, `category = ?, edited = edited | ${EDITED_CATEGORY}`, value);
  }
  setNote(id: number, note: string) {
    return this.edit(id, "note = ?", note.trim());
  }
  async setFavourite(ids: number[], on: boolean) {
    await this.db.run(`UPDATE shots SET favourite = ? WHERE id IN (${marks(ids.length)})`, on ? 1 : 0, ...ids);
  }
  /** Someone looked and decided it is not private after all. */
  async clearSensitive(id: number) {
    await this.db.run("UPDATE shots SET sensitive = NULL WHERE id = ?", id);
  }

  private edit(id: number, set: string, value: Param) {
    return this.db.tx(async (t) => {
      await t.run(`UPDATE shots SET ${set} WHERE id = ?`, value, id);
      await reindex(t, id);
    });
  }

  async addTag(ids: number[], raw: string): Promise<string | null> {
    const tag = normalize(raw).replace(/^#/, "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!tag) return null;
    await this.db.tx(async (t) => {
      for (const id of ids) {
        await t.run("INSERT INTO shot_tags (shot_id, tag, origin) VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET origin = 1", id, tag);
        await reindex(t, id);
      }
    });
    return tag;
  }

  async removeTag(id: number, tag: string): Promise<void> {
    await this.db.tx(async (t) => {
      await t.run("UPDATE shot_tags SET origin = -1 WHERE shot_id = ? AND tag = ?", id, tag);
      await reindex(t, id);
    });
  }

  async popularTags(limit = 24): Promise<{ tag: string; count: number }[]> {
    return this.db.all("SELECT t.tag, count(*) count FROM shot_tags t JOIN shots s ON s.id = t.shot_id WHERE t.origin >= 0 AND s.away_at IS NULL GROUP BY t.tag HAVING count > 1 ORDER BY max(t.origin) DESC, count DESC LIMIT ?", limit);
  }

  // --- Collections ---------------------------------------------------------------------------------------------

  async createCollection(name: string, query: string | null = null, now = Date.now()): Promise<number> {
    return (await this.db.run("INSERT INTO collections (name, query, created_at) VALUES (?, ?, ?)", name.trim(), query, now)).lastId;
  }
  async renameCollection(id: number, name: string) {
    await this.db.run("UPDATE collections SET name = ? WHERE id = ?", name.trim(), id);
  }
  async deleteCollection(id: number) {
    await this.db.run("DELETE FROM collections WHERE id = ?", id);
  }
  async addToCollection(collectionId: number, ids: number[]) {
    await this.db.tx(async (t) => {
      for (const id of ids) await t.run("INSERT OR IGNORE INTO collection_shots (collection_id, shot_id) VALUES (?, ?)", collectionId, id);
    });
  }
  async removeFromCollection(collectionId: number, ids: number[]) {
    await this.db.run(`DELETE FROM collection_shots WHERE collection_id = ? AND shot_id IN (${marks(ids.length)})`, collectionId, ...ids);
  }

  async collections(): Promise<Collection[]> {
    const rows = await this.db.all<{ id: number; name: string; query: string | null; count: number }>(
      `SELECT c.id, c.name, c.query, (SELECT count(*) FROM collection_shots cs JOIN shots s ON s.id = cs.shot_id WHERE cs.collection_id = c.id AND s.away_at IS NULL) count FROM collections c ORDER BY c.created_at DESC`,
    );
    const covers = await this.db.all<ShotRow & { collection_id: number }>(
      `SELECT * FROM (
         SELECT cs.collection_id, ${SHOT_COLUMNS}, row_number() OVER (PARTITION BY cs.collection_id ORDER BY s.taken_at DESC) n
         FROM collection_shots cs JOIN shots s ON s.id = cs.shot_id WHERE s.away_at IS NULL) WHERE n <= 3`,
    );
    return rows.map((r) => ({ ...r, covers: covers.filter((c) => c.collection_id === r.id).map(toShot) }));
  }

  // --- Tidying -------------------------------------------------------------------------------------------------

  /** Groups of the same screenshot, best copy first: favourites, then the newest. */
  async duplicates(): Promise<Shot[][]> {
    const groups = await this.duplicateIds();
    const shots = new Map((await Promise.all(chunk(groups.flat(), 400).map((c) => this.byIds(c)))).flat().map((s) => [s.id, s]));
    return groups
      .map((g) => g.flatMap((id) => shots.get(id) ?? []).sort((a, b) => Number(b.favourite) - Number(a.favourite) || b.takenAt - a.takenAt))
      .filter((g) => g.length > 1)
      .sort((a, b) => b[0]!.takenAt - a[0]!.takenAt);
  }

  private async duplicateIds(): Promise<number[][]> {
    const rows = await this.db.all<{ id: number; hash: string }>("SELECT id, hash FROM shots WHERE status = 1 AND away_at IS NULL ORDER BY taken_at");
    const pairs = lookalikes(rows);
    // Only pictures that already look the same are worth reading the text of.
    const texts = new Map<number, string>();
    for (const part of chunk([...new Set(pairs.flat())], 400)) {
      const found = await this.db.all<{ id: number; text: string }>(`SELECT shot_id id, substr(body, 1, 1500) text FROM texts WHERE shot_id IN (${marks(part.length)})`, ...part);
      for (const f of found) texts.set(f.id, f.text);
    }
    return groupSame(pairs, texts);
  }

  /** How many screenshots `duplicates` and `oldCodes` would suggest deleting. */
  async clutter(now = Date.now()): Promise<number> {
    return (await this.duplicateIds()).reduce((n, g) => n + g.length - 1, 0) + (await this.oldCodes(now)).length;
  }

  /** One-time codes stop working within minutes. Anything kept on purpose is left out. */
  async oldCodes(now = Date.now()): Promise<Shot[]> {
    return this.stale("s.sensitive = 'code' AND s.taken_at < ?", now - 86_400_000);
  }

  /** Tickets and boarding passes from more than two months ago. */
  async oldTickets(now = Date.now()): Promise<Shot[]> {
    return this.stale("s.category IN ('travel', 'events') AND s.taken_at < ?", now - 60 * 86_400_000);
  }

  private async stale(where: string, before: number): Promise<Shot[]> {
    const rows = await this.db.all<ShotRow>(
      `SELECT ${SHOT_COLUMNS} FROM shots s WHERE ${where} AND s.away_at IS NULL AND s.favourite = 0 AND s.note = '' AND s.id NOT IN (SELECT shot_id FROM collection_shots)
       ORDER BY s.taken_at DESC LIMIT 500`, before,
    );
    return rows.map(toShot);
  }

  // --- Settings and recent searches ----------------------------------------------------------------------------

  async setting(key: string): Promise<string | null> {
    return (await this.db.first<{ value: string }>("SELECT value FROM settings WHERE key = ?", key))?.value ?? null;
  }
  async setSetting(key: string, value: string) {
    await this.db.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT DO UPDATE SET value = excluded.value", key, value);
  }
  async rememberSearch(q: string, now = Date.now()) {
    const text = q.trim();
    if (text.length < 2) return;
    await this.db.tx(async (t) => {
      await t.run("INSERT INTO searches (q, at) VALUES (?, ?) ON CONFLICT DO UPDATE SET at = excluded.at", text, now);
      await t.run("DELETE FROM searches WHERE q NOT IN (SELECT q FROM searches ORDER BY at DESC LIMIT 12)");
    });
  }
  async recentSearches(): Promise<string[]> {
    return (await this.db.all<{ q: string }>("SELECT q FROM searches ORDER BY at DESC LIMIT 8")).map((r) => r.q);
  }
  async clearSearches() {
    await this.db.run("DELETE FROM searches");
  }
}

/** Rewrites one screenshot's entry in the search index from what is stored. */
async function reindex(t: Tx, id: number): Promise<void> {
  const s = await t.first<{ title: string; category: CategoryId; note: string; app: string | null; body: string | null }>(
    "SELECT s.title, s.category, s.note, s.app, t.body FROM shots s LEFT JOIN texts t ON t.shot_id = s.id WHERE s.id = ?", id,
  );
  await t.run("DELETE FROM shots_fts WHERE rowid = ?", id);
  if (!s) return;
  const tags = (await t.all<{ tag: string }>("SELECT tag FROM shot_tags WHERE shot_id = ? AND origin >= 0", id)).map((r) => r.tag);
  await t.run(
    "INSERT INTO shots_fts (rowid, title, tags, note, app, body) VALUES (?, ?, ?, ?, ?, ?)",
    id, s.title, [...tags, category(s.category).words].join(" "), s.note, s.app ?? "", [s.body ?? "", ...plainNumbers(s.body ?? "")].join("\n"),
  );
}

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** Lines are stored as plain arrays, which takes about half the space of objects. */
function packLines(lines: OcrLine[]): string {
  return JSON.stringify(lines.map((l) => [l.t, r4(l.x), r4(l.y), r4(l.w), r4(l.h), ...(l.wx ?? []).map(r4)]));
}

function unpackLines(json: string | null): OcrLine[] {
  if (!json) return [];
  return (JSON.parse(json) as [string, number, number, number, number, ...number[]][]).map(([t, x, y, w, h, ...wx]) => ({ t, x, y, w, h, ...(wx.length ? { wx } : {}) }));
}
