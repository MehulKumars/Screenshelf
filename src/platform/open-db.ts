import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { Db, type Param, type RawDb } from "@/db/driver";
import { migrate } from "@/db/schema";
import { databaseKey } from "./keys";

const FILE = "library.db";

function wrap(d: SQLiteDatabase): RawDb {
  return {
    exec: (sql) => d.execAsync(sql),
    run: async (sql, params) => {
      const r = await d.runAsync(sql, params);
      return { changes: r.changes, lastId: r.lastInsertRowId };
    },
    all: <T>(sql: string, params: Param[]) => d.getAllAsync<T>(sql, params),
    close: () => d.closeAsync(),
  };
}

async function open(key: string): Promise<Db> {
  const d = await openDatabaseAsync(FILE, { useNewConnection: true });
  try {
    // Must come first: until the key is set the file is unreadable.
    await d.execAsync(`PRAGMA key = "x'${key}'"`);
    const cipher = await d.getFirstAsync<{ cipher_version?: string }>("PRAGMA cipher_version");
    // Plain SQLite silently ignores PRAGMA key. Never store anyone's text unencrypted because a build was set up wrong.
    if (!cipher?.cipher_version) throw new Error("This build has no database encryption");
    await d.getFirstAsync("SELECT count(*) FROM sqlite_master");
    await d.execAsync("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA temp_store = MEMORY; PRAGMA cache_size = -16000;");
    const db = new Db(wrap(d));
    await migrate(db);
    return db;
  } catch (e) {
    await d.closeAsync().catch(() => {});
    throw e;
  }
}

/** `reset` means an unreadable library was replaced with an empty one. */
export async function openDb(): Promise<{ db: Db; reset: boolean }> {
  const { key, created } = await databaseKey();
  try {
    return { db: await open(key), reset: false };
  } catch (e) {
    // A new key with an old file happens when a phone backup is restored: the file comes back, the key by design does not.
    // Nothing can read that file any more. For any other failure, keep the file and report the problem.
    if (!created) throw e;
    await deleteDatabaseAsync(FILE);
    return { db: await open(key), reset: true };
  }
}
