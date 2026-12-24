import { openDatabaseAsync } from "expo-sqlite";
import { Db } from "@/db/driver";
import { migrate } from "@/db/schema";

/** Browser preview only: sample data, in memory, nothing encrypted because nothing is kept. */
export async function openDb(): Promise<{ db: Db; reset: boolean }> {
  const d = await openDatabaseAsync(":memory:");
  const db = new Db({
    exec: (sql) => d.execAsync(sql),
    run: async (sql, params) => {
      const r = await d.runAsync(sql, params);
      return { changes: r.changes, lastId: r.lastInsertRowId };
    },
    all: (sql, params) => d.getAllAsync(sql, params),
    close: () => d.closeAsync(),
  });
  await migrate(db);
  return { db, reset: false };
}
