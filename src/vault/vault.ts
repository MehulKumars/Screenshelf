import type { Db } from "@/db/driver";
import type { Kept, Library } from "@/db/library";

export interface VaultItem {
  id: number;
  file: string;
  mime: string;
  width: number;
  height: number;
  takenAt: number;
  title: string;
  note: string;
  tint: string;
  filename: string;
  /** What was added by hand, as JSON. */
  kept: string;
}

/** The parts that touch files, keys and the photo library. Tests pass in a stand-in. */
export interface VaultFiles {
  /** Copies the original out of the photo library, encrypts it, and checks the encrypted copy opens to the same bytes. */
  seal(assetId: string): Promise<{ file: string; mime: string }>;
  /** Decrypts into memory, as a data URI. */
  open(file: string, mime: string): Promise<string>;
  /** Decrypts and saves back to the photo library. Returns how the phone now knows it, if it can tell. */
  restore(file: string, mime: string, was: { filename: string; takenAt: number }): Promise<{ assetId: string; uri: string; filename: string } | null>;
  remove(file: string): Promise<void>;
  /** Asks the system to delete originals. Returns the ones that are gone. */
  deleteOriginals(assetIds: string[]): Promise<string[]>;
  list(): Promise<string[]>;
}

/**
 * An encrypted place for screenshots that should not sit in the gallery.
 *
 * The order of steps matters more than anything else here. The original is only deleted once a checked, encrypted copy
 * exists and is recorded, so a crash at any point leaves at least one good copy.
 */
export class Vault {
  constructor(private readonly db: Db, private readonly library: Library, private readonly files: VaultFiles) {}

  async items(search = ""): Promise<VaultItem[]> {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const where = words.map(() => "instr(lower(title || ' ' || note || ' ' || body), ?) > 0").join(" AND ") || "1";
    return this.db.all(`SELECT id, file, mime, width, height, taken_at AS takenAt, title, note, tint, filename, kept FROM vault WHERE ${where} ORDER BY taken_at DESC`, ...words);
  }

  /** Moves screenshots in. Returns how many moved; 0 means the person kept the originals and nothing changed. */
  async moveIn(shotIds: number[]): Promise<number> {
    const added: { vaultId: number; file: string; shotId: number; assetId: string }[] = [];
    try {
      for (const id of shotIds) {
        const shot = await this.library.detail(id);
        if (!shot) continue;
        const { file, mime } = await this.files.seal(shot.assetId);
        const { lastId } = await this.db.run(
          "INSERT INTO vault (file, mime, width, height, taken_at, title, body, note, tint, filename, kept) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          file, mime, shot.width, shot.height, shot.takenAt, shot.title, shot.text, shot.note, shot.tint, shot.filename, JSON.stringify(await this.library.kept(id)),
        );
        added.push({ vaultId: lastId, file, shotId: id, assetId: shot.assetId });
      }
    } catch (e) {
      await this.undo(added); // No original has been touched yet.
      throw e;
    }
    if (!added.length) return 0;

    // From here on originals may be gone, so a vault copy is only removed when its original is known to still exist.
    // If this throws we do not know, and keeping both copies is the safe answer.
    const gone = new Set(await this.files.deleteOriginals(added.map((a) => a.assetId)));
    const moved = added.filter((a) => gone.has(a.assetId));
    await this.library.forget(moved.map((a) => a.shotId));
    await this.undo(added.filter((a) => !gone.has(a.assetId)));
    return moved.length;
  }

  private async undo(added: { vaultId: number; file: string }[]) {
    for (const a of added) {
      await this.db.run("DELETE FROM vault WHERE id = ?", a.vaultId);
      await this.files.remove(a.file);
    }
  }

  open(item: VaultItem): Promise<string> {
    return this.files.open(item.file, item.mime);
  }

  /** Puts a screenshot back in the photo library and in the app, as it was, then removes the vault copy. */
  async moveOut(item: VaultItem): Promise<void> {
    const back = await this.files.restore(item.file, item.mime, item);
    // The picture is safe from here on. If this fails, the next look through the phone still finds it.
    if (back) {
      const kept: Kept = { note: item.note, ...(JSON.parse(item.kept) as Kept) };
      await this.library.takeBack({ ...back, width: item.width, height: item.height, takenAt: item.takenAt }, kept).catch((e) => console.warn("Could not bring back its details:", e));
    }
    await this.discard(item);
  }

  async discard(item: VaultItem): Promise<void> {
    await this.db.run("DELETE FROM vault WHERE id = ?", item.id);
    await this.files.remove(item.file);
  }

  /** Clears files left behind if the app closed between writing a file and recording it. */
  async sweep(): Promise<void> {
    const known = new Set((await this.db.all<{ file: string }>("SELECT file FROM vault")).map((r) => r.file));
    for (const f of await this.files.list()) if (!known.has(f)) await this.files.remove(f);
  }
}
