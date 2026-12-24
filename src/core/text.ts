const COMBINING = /[\u0300-\u036f]/g;

/** Lowercase and strip Latin accents, matching how the search index stores words. */
export function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(COMBINING, "").normalize("NFC");
}

const WORD = /[\p{L}\p{N}\p{M}]+/gu;

/** Splits text the same way the index tokenizer does. Vowel signs stay inside Hindi words. */
export function tokenize(s: string): string[] {
  return normalize(s).match(WORD) ?? [];
}

/** Numbers with their separators removed, so "₹1,24,990" and "98111 04527" can be found by typing the digits. */
export function plainNumbers(s: string): string[] {
  const out = new Set<string>();
  for (const m of s.matchAll(/\d[\d, -]*\d/g)) {
    const n = m[0].replace(/\D/g, "");
    if (n !== m[0] && n.length >= 4 && n.length <= 16) out.add(n);
  }
  return [...out];
}

/** Common words that say nothing about a screenshot. */
export const STOPWORDS = new Set(
  (
    "a an the and or but if then else of to in on at by for with from as is are was were be been being am i me my mine we " +
    "our ours us you your yours he him his she her hers it its they them their this that these those there here what which who " +
    "whom when where why how all any both each few more most other some such no nor not only own same so than too very can will " +
    "just do does did doing done have has had having would could should may might must shall about into over after before again " +
    "out up down off under once also get got go going went come came one two re ve ll don didn doesn isn wasn aren won im ive " +
    "hai ka ki ke ko se mein aur ye yeh wo woh tha thi the ho bhi"
  ).split(" "),
);

/** Words people wrap around a request that are not part of what they are looking for. */
export const FILLER = new Set(
  (
    "show find search give look looking need want wanted see open bring pull fetch please screenshot screenshots screen shot shots " +
    "screengrab image images picture pictures pic pics photo photos saved took taken captured something anything thing things stuff " +
    "like related said says saying called named containing contains hey bro yaar wala wali dikhao dikha mujhe chahiye remember"
  ).split(" "),
);

/** Buttons and labels that appear on every app's screen. They make poor titles and tags. */
export const INTERFACE_WORDS = new Set(
  (
    "ok okay cancel done back next close save share edit delete send reply search home menu more less settings profile account " +
    "notifications notification login logout signin signup sign log skip continue submit view details open copy copied paste select " +
    "following follow follows followers likes liked comment comments repost shares views online typing seen today yesterday tomorrow " +
    "am pm mon tue wed thu fri sat sun monday tuesday wednesday thursday friday saturday sunday jan feb mar apr jun jul aug sep oct nov " +
    "dec january february march april june july august september october november december new all app apps page tap click swipe " +
    "see show hide update updated download install add remove yes no help support learn read min mins hour hours day days ago https " +
    "http www com org net html info use using used make made time date total item items number name write call questions amount due valid minutes anyone please send sent receive received"
  ).split(" "),
);

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Levenshtein distance that gives up once it passes `max`. Swapped neighbours count as one edit. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let v = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2]! + 1);
      row.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length]!;
}

/** Folds characters that text recognition commonly confuses, so "lnv0ice" and "invoice" compare equal. */
export function foldOcr(s: string): string {
  return s.replace(/rn/g, "m").replace(/vv/g, "w").replace(/0/g, "o").replace(/[1l|]/g, "i").replace(/5/g, "s").replace(/8/g, "b");
}
