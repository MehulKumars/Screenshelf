import type { Db } from "./driver";

/** Each entry moves the database forward one version. Never edit one that has shipped; add another. */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE shots (
    id INTEGER PRIMARY KEY,
    asset_id TEXT NOT NULL UNIQUE,
    uri TEXT NOT NULL,
    filename TEXT NOT NULL DEFAULT '',
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    taken_at INTEGER NOT NULL,
    status INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 0,
    engine INTEGER NOT NULL DEFAULT 0,
    edited INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'other',
    app TEXT,
    note TEXT NOT NULL DEFAULT '',
    favourite INTEGER NOT NULL DEFAULT 0,
    sensitive TEXT,
    has_link INTEGER NOT NULL DEFAULT 0,
    hash TEXT NOT NULL DEFAULT '',
    tint TEXT NOT NULL DEFAULT '',
    -- when it disappeared from the phone; kept for a while in case it comes back
    away_at INTEGER
  );
  CREATE INDEX shots_by_time ON shots (taken_at DESC, id DESC) WHERE away_at IS NULL;
  CREATE INDEX shots_by_category ON shots (category, taken_at DESC, id DESC) WHERE away_at IS NULL;
  CREATE INDEX shots_waiting ON shots (taken_at DESC) WHERE status = 0 AND away_at IS NULL;

  CREATE TABLE texts (
    shot_id INTEGER PRIMARY KEY REFERENCES shots (id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    lines TEXT NOT NULL
  );

  -- origin: 0 found automatically, 1 added by hand, -1 removed by hand and must stay removed
  CREATE TABLE shot_tags (
    shot_id INTEGER NOT NULL REFERENCES shots (id) ON DELETE CASCADE,
    tag TEXT NOT NULL,
    origin INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (shot_id, tag)
  ) WITHOUT ROWID;
  CREATE INDEX tags_by_name ON shot_tags (tag);

  CREATE TABLE entities (
    shot_id INTEGER NOT NULL REFERENCES shots (id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    value TEXT NOT NULL
  );
  CREATE INDEX entities_by_shot ON entities (shot_id);

  CREATE TABLE collections (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    query TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE collection_shots (
    collection_id INTEGER NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
    shot_id INTEGER NOT NULL REFERENCES shots (id) ON DELETE CASCADE,
    PRIMARY KEY (collection_id, shot_id)
  ) WITHOUT ROWID;
  CREATE INDEX collections_by_shot ON collection_shots (shot_id);

  CREATE TABLE vault (
    id INTEGER PRIMARY KEY,
    file TEXT NOT NULL UNIQUE,
    mime TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    taken_at INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    tint TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE searches (q TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;

  -- Marks count as letters so Hindi words are not cut at every vowel sign.
  CREATE VIRTUAL TABLE shots_fts USING fts5 (
    title, tags, note, app, body,
    content = '', contentless_delete = 1, prefix = '2 3',
    tokenize = "unicode61 remove_diacritics 2 categories 'L* N* Co Mn Mc'"
  );
  CREATE VIRTUAL TABLE shots_vocab USING fts5vocab (shots_fts, row);
  `,
  // What a screenshot needs to come back out of the vault as it was: its name, and what was added to it by hand (JSON).
  `
  ALTER TABLE vault ADD COLUMN filename TEXT NOT NULL DEFAULT '';
  ALTER TABLE vault ADD COLUMN kept TEXT NOT NULL DEFAULT '{}';
  `,
];

export async function migrate(db: Db): Promise<void> {
  await db.raw.exec("PRAGMA foreign_keys = ON");
  const version = (await db.first<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0;
  for (let v = version; v < MIGRATIONS.length; v++) {
    await db.raw.exec("BEGIN IMMEDIATE");
    try {
      await db.raw.exec(MIGRATIONS[v]!);
      await db.raw.exec(`PRAGMA user_version = ${v + 1}`);
      await db.raw.exec("COMMIT");
    } catch (e) {
      await db.raw.exec("ROLLBACK").catch(() => {});
      throw e;
    }
  }
}
