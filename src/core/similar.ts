/** Number of differing bits between two 64-bit hashes written as 16 hex characters. */
export function hashDistance(a: string, b: string): number {
  let n = 0;
  for (let i = 0; i < 16; i += 4) {
    let x = parseInt(a.slice(i, i + 4), 16) ^ parseInt(b.slice(i, i + 4), 16);
    while (x) {
      x &= x - 1;
      n++;
    }
  }
  return n;
}

export interface Hashed {
  id: number;
  hash: string;
  text: string;
}

const wordsOf = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

function sameText(a: Set<string>, b: Set<string>): boolean {
  if (!a.size && !b.size) return true;
  let both = 0;
  for (const w of a) if (b.has(w)) both++;
  return both / (a.size + b.size - both) >= 0.85;
}

/**
 * Groups screenshots that are the same picture. Two chats look alike to a picture hash, so the text has to agree too.
 * Hashes are split into four bands: any pair within 3 bits must share at least one, which avoids comparing every pair.
 */
export function findDuplicates(items: Hashed[], maxDistance = 3): number[][] {
  const bands = new Map<string, number[]>();
  const parent = items.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
  const words = new Map<number, Set<string>>();
  const getWords = (i: number) => {
    let w = words.get(i);
    if (!w) words.set(i, (w = wordsOf(items[i]!.text)));
    return w;
  };

  items.forEach((item, i) => {
    if (item.hash.length !== 16) return;
    for (let b = 0; b < 4; b++) {
      const key = b + item.hash.slice(b * 4, b * 4 + 4);
      const bucket = bands.get(key) ?? [];
      // Plain screens fill a bucket with thousands of entries. Comparing with the most recent ones is enough.
      for (const j of bucket.slice(-60)) {
        if (root(i) === root(j)) continue;
        if (hashDistance(item.hash, items[j]!.hash) <= maxDistance && sameText(getWords(i), getWords(j))) parent[root(i)] = root(j);
      }
      bucket.push(i);
      bands.set(key, bucket);
    }
  });

  const groups = new Map<number, number[]>();
  items.forEach((item, i) => {
    const r = root(i);
    groups.set(r, [...(groups.get(r) ?? []), item.id]);
  });
  return [...groups.values()].filter((g) => g.length > 1);
}
