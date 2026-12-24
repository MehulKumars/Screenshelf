import type * as Data from "./data/related";

interface Table {
  words: string[];
  ranks: Uint16Array;
  ids: Uint16Array;
  sims: Uint8Array;
  per: number;
}

const NONE = 0xffff;
let table: Table | null = null;

function bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Decoded on first use and kept. `require` keeps 1.5 MB of data out of app start-up. */
function load(): Table {
  if (table) return table;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const d = require("./data/related") as typeof Data;
  table = {
    words: d.WORDS.split(" "),
    ranks: new Uint16Array(bytes(d.RANKS).buffer),
    ids: new Uint16Array(bytes(d.IDS).buffer),
    sims: bytes(d.SIMS),
    per: d.NEIGHBOURS,
  };
  return table;
}

function indexOf(t: Table, word: string): number {
  let lo = 0;
  let hi = t.words.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const w = t.words[mid]!;
    if (w === word) return mid;
    if (w < word) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

export interface RelatedWord {
  word: string;
  /** Cosine similarity, 0 to 1. */
  sim: number;
}

/** Words used in similar contexts, closest first. Empty for names, codes and unknown words. */
export function relatedWords(word: string, limit = 8): RelatedWord[] {
  const t = load();
  const i = indexOf(t, word);
  if (i < 0) return [];
  const out: RelatedWord[] = [];
  for (let k = 0; k < t.per && out.length < limit; k++) {
    const id = t.ids[i * t.per + k]!;
    if (id === NONE) break;
    out.push({ word: t.words[id]!, sim: t.sims[i * t.per + k]! / 255 });
  }
  return out;
}

/** How common a word is in English: 0 is the most common, null means it is not in the table. */
export function wordRank(word: string): number | null {
  const t = load();
  const i = indexOf(t, word);
  return i < 0 ? null : t.ranks[i]!;
}
