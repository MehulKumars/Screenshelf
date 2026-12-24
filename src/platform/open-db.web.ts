import { Db, type Param } from "@/db/driver";
import { migrate } from "@/db/schema";

interface WasmDb {
  exec(options: { sql: string; bind?: Param[]; rowMode?: "object"; returnValue?: "resultRows" }): unknown;
  changes(): number;
  selectValue(sql: string): number;
  close(): void;
}

/**
 * Browser preview only: sample data, in memory, nothing encrypted because nothing is kept. Uses the official SQLite build
 * because the browser version inside expo-sqlite has no full-text search. scripts/preview.mjs puts it at /sqlite.
 */
export async function openDb(): Promise<{ db: Db; reset: boolean }> {
  const load = new Function("url", "return import(url)") as (url: string) => Promise<{ default: () => Promise<{ oo1: { DB: new (path: string) => WasmDb } }> }>;
  const sqlite = await (await load("/sqlite/index.mjs")).default();
  const d = new sqlite.oo1.DB(":memory:");
  const db = new Db({
    exec: async (sql) => void d.exec({ sql }),
    run: async (sql, params) => {
      d.exec({ sql, bind: params.length ? params : undefined });
      return { changes: d.changes(), lastId: d.selectValue("SELECT last_insert_rowid()") };
    },
    all: async <T>(sql: string, params: Param[]) => d.exec({ sql, bind: params.length ? params : undefined, rowMode: "object", returnValue: "resultRows" }) as T[],
    close: async () => d.close(),
  });
  await migrate(db);
  return { db, reset: false };
}
