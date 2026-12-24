export type Param = string | number | null;

/** The few things we need from a SQLite binding. Phones use expo-sqlite, tests use Node's own. */
export interface RawDb {
  exec(sql: string): Promise<void>;
  run(sql: string, params: Param[]): Promise<{ changes: number; lastId: number }>;
  all<T>(sql: string, params: Param[]): Promise<T[]>;
  close(): Promise<void>;
}

export interface Tx {
  run(sql: string, ...params: Param[]): Promise<{ changes: number; lastId: number }>;
  all<T>(sql: string, ...params: Param[]): Promise<T[]>;
  first<T>(sql: string, ...params: Param[]): Promise<T | null>;
}

/**
 * Wraps a connection so writes queue behind each other. Indexing and taps share one connection, and without this a tap
 * could land inside the indexer's transaction and vanish if that transaction rolled back.
 */
export class Db implements Tx {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(readonly raw: RawDb) {}

  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const next = this.queue.then(job, job);
    this.queue = next.catch(() => {});
    return next;
  }

  private direct: Tx = {
    run: (sql, ...params) => this.raw.run(sql, params),
    all: (sql, ...params) => this.raw.all(sql, params),
    first: async <T>(sql: string, ...params: Param[]) => (await this.raw.all<T>(sql, params))[0] ?? null,
  };

  run = (sql: string, ...params: Param[]) => this.exclusive(() => this.raw.run(sql, params));
  all = this.direct.all;
  first = this.direct.first;

  tx<T>(job: (t: Tx) => Promise<T>): Promise<T> {
    return this.exclusive(async () => {
      await this.raw.exec("BEGIN IMMEDIATE");
      try {
        const result = await job(this.direct);
        await this.raw.exec("COMMIT");
        return result;
      } catch (e) {
        await this.raw.exec("ROLLBACK").catch(() => {});
        throw e;
      }
    });
  }
}
