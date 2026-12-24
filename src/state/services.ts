import { Library } from "@/db/library";
import { Searcher } from "@/db/search";
import { Indexer } from "@/indexer/indexer";
import { openDb } from "@/platform/open-db";
import { hindiByDefault, photoSource } from "@/platform/photos";
import { vaultFiles } from "@/platform/vault-files";
import { Vault } from "@/vault/vault";
import { Prefs } from "./prefs";

export interface Services {
  library: Library;
  searcher: Searcher;
  indexer: Indexer;
  vault: Vault;
  prefs: Prefs;
  /** True when the saved library could not be read and a new one was started. */
  reset: boolean;
}

async function start(): Promise<Services> {
  const { db, reset } = await openDb();
  const library = new Library(db);
  const prefs = await Prefs.load(library, { hindi: hindiByDefault() });
  const searcher = new Searcher(db);
  const indexer = new Indexer(library, photoSource(() => ({ hindi: prefs.get().hindi, allowCloud: prefs.get().allowCloud })), () => searcher.invalidate());
  await indexer.restore();
  const vault = new Vault(db, library, vaultFiles);
  vault.sweep().catch(() => {});
  return { library, searcher, indexer, vault, prefs, reset };
}

let started: Promise<Services> | null = null;

/** One set for the whole app, shared by the screens and the background task. A failed start can be tried again. */
export function getServices(): Promise<Services> {
  started ??= start().catch((e) => {
    started = null;
    throw e;
  });
  return started;
}
