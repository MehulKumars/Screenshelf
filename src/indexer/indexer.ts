import { dateFromFilename } from "@/core/apps";
import { understand } from "@/core/understand";
import type { RawAnalysis } from "@/core/types";
import type { Library } from "@/db/library";

export type PhotoAccess = "all" | "limited" | "none";

/** What the indexer needs from the phone. Tests pass in a stand-in. */
export interface Source {
  access(): Promise<PhotoAccess>;
  list(options: { everything: boolean; folders: string[] }): Promise<{ id: string; uri: string; filename: string; width: number; height: number; takenAt: number }[]>;
  read(id: string): Promise<RawAnalysis>;
}

export interface IndexState {
  running: boolean;
  paused: boolean;
  total: number;
  ready: number;
  waiting: number;
  unreadable: number;
  /** Goes up every time stored screenshots change, so screens know to refresh. */
  revision: number;
}

/** How many to line up at a time. New screenshots go to the front of the next line. */
const QUEUE = 16;
const PARALLEL = 2;

type Waiting = Awaited<ReturnType<Library["nextWaiting"]>>[number];

const pause = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Keeps the library in step with the phone. Progress lives in the database, so stopping at any point is safe and the
 * next run carries on from there.
 */
export class Indexer {
  private state: IndexState = { running: false, paused: false, total: 0, ready: 0, waiting: 0, unreadable: 0, revision: 0 };
  private listeners = new Set<() => void>();
  private stopRequested = false;
  private again = false;
  private current: Promise<void> | null = null;
  private shownAt = 0;
  private countedAt = 0;

  constructor(private readonly library: Library, private readonly source: Source, private readonly onIndexChanged: () => void = () => {}) {}

  getState = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private set(patch: Partial<IndexState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  /** Call after changing stored screenshots from outside the indexer, such as deleting some. */
  async refresh(): Promise<void> {
    this.onIndexChanged();
    this.set({ ...(await this.library.progress()), revision: this.state.revision + 1 });
  }

  /** Looks for new and deleted screenshots, then reads whatever is waiting. Calls while running are folded into one more pass. */
  sync(options: { maxMs?: number } = {}): Promise<void> {
    if (this.current) {
      this.again = true;
      return this.current;
    }
    this.stopRequested = false;
    this.current = this.run(options.maxMs ?? Infinity).finally(() => {
      this.current = null;
      this.set({ running: false });
    });
    return this.current;
  }

  private async run(maxMs: number) {
    const deadline = Date.now() + maxMs;
    do {
      this.again = false;
      await this.scan();
      if (!this.state.paused) await this.readWaiting(deadline);
    } while (this.again && !this.stopRequested && Date.now() < deadline);
  }

  /** Finishes the pictures being read right now, then stops. */
  stop() {
    this.stopRequested = true;
  }

  async setPaused(paused: boolean) {
    this.set({ paused });
    await this.library.setSetting("paused", paused ? "1" : "0");
    if (paused) this.stop();
    else void this.sync();
  }

  async restore() {
    this.set({ paused: (await this.library.setting("paused")) === "1" });
    await this.refresh();
  }

  private async scan() {
    const access = await this.source.access();
    if (access === "none") return this.refresh();
    const folders = JSON.parse((await this.library.setting("folders")) ?? "[]") as string[];
    const found = await this.source.list({ everything: access === "limited", folders });
    const before = this.state.total;
    const added = await this.library.addFound(found.map((f) => ({ assetId: f.id, uri: f.uri, filename: f.filename, width: f.width, height: f.height, takenAt: dateFromFilename(f.filename) ?? f.takenAt })));
    const hidden = await this.library.hideMissing(new Set(found.map((f) => f.id)));
    await this.library.requeue("outdated");
    if (added || hidden || before === 0) await this.refresh();
  }

  private async readWaiting(deadline: number) {
    const over = () => this.stopRequested || Date.now() >= deadline;
    let read = 0;
    while (!over()) {
      const queue = await this.library.nextWaiting(QUEUE);
      if (!queue.length) break;
      this.set({ running: true });
      const worker = async () => {
        for (let shot = queue.shift(); shot && !over(); shot = queue.shift()) {
          await this.readOne(shot);
          read++;
          await this.show();
          await pause(); // Let taps and scrolling through between pictures.
        }
      };
      await Promise.all(Array.from({ length: PARALLEL }, worker));
    }
    if (read) await this.refresh();
  }

  /** Saved straight away, so nothing is lost if the app is closed, and a bank code is covered as soon as it is recognised. */
  private async readOne(shot: Waiting) {
    await this.library.startAttempt([shot.id]);
    try {
      const raw = await this.source.read(shot.assetId);
      const result = understand({ raw, width: shot.width, height: shot.height, filename: shot.filename });
      await this.library.saveRead([{ id: shot.id, hash: raw.hash, result }]);
    } catch (e) {
      console.warn(`Could not read ${shot.assetId}:`, e instanceof Error ? e.message : e);
      await this.library.markUnreadable(shot.id);
    }
  }

  /** The first result shows at once. After that, bigger libraries refresh less often, because each refresh reloads the list. */
  private async show() {
    const now = Date.now();
    if (now - this.shownAt > 1200 + this.state.total * 0.4) {
      this.shownAt = this.countedAt = now;
      await this.refresh();
    } else if (now - this.countedAt > 400) {
      this.countedAt = now;
      this.set(await this.library.progress());
    }
  }
}
