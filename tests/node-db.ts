import { createRequire } from "node:module";
import type { DatabaseSync as Database } from "node:sqlite";
import { Db, type RawDb } from "@/db/driver";
import { migrate } from "@/db/schema";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };

/** Real SQLite in memory, so tests run the same SQL as the phone. */
export async function openTestDb(): Promise<Db> {
  const d = new DatabaseSync(":memory:");
  const cache = new Map<string, ReturnType<Database["prepare"]>>();
  const prepare = (sql: string) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = d.prepare(sql)));
    return s;
  };
  const raw: RawDb = {
    exec: async (sql) => void d.exec(sql),
    run: async (sql, params) => {
      const r = prepare(sql).run(...params);
      return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
    },
    all: async <T>(sql: string, params: (string | number | null)[]) => prepare(sql).all(...params) as T[],
    close: async () => d.close(),
  };
  const db = new Db(raw);
  await migrate(db);
  return db;
}
