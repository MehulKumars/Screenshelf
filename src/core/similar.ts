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

const wordsOf = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

function sameText(a: Set<string>, b: Set<string>): boolean {
  if (!a.size && !b.size) return true;
  let both = 0;
  for (const w of a) if (b.has(w)) both++;
  return both / (a.size + b.size - both) >= 0.85;
}

/**
 * Pairs of pictures that look the same. Hashes are split into four bands: any pair within 3 bits must share at least
 * one, which avoids comparing every pair.
 */
export function lookalikes(items: { id: number; hash: string }[], maxDistance = 3): [number, number][] {
  const bands = new Map<string, number[]>();
  const pairs = new Map<string, [number, number]>();
  items.forEach((item, i) => {
    if (item.hash.length !== 16) return;
    for (let b = 0; b < 4; b++) {
      const key = b + item.hash.slice(b * 4, b * 4 + 4);
      const bucket = bands.get(key) ?? [];
      // Plain screens fill a bucket with thousands of entries. Comparing with the most recent ones is enough.
      for (const j of bucket.slice(-60)) {
        const other = items[j]!;
        if (hashDistance(item.hash, other.hash) <= maxDistance) pairs.set(`${other.id}/${item.id}`, [other.id, item.id]);
      }
      bucket.push(i);
      bands.set(key, bucket);
    }
  });
  return [...pairs.values()];
}

/** Two chats look alike to a picture hash, so the text has to agree before anything is called a duplicate. */
export function groupSame(pairs: [number, number][], texts: Map<number, string>): number[][] {
  const words = new Map<number, Set<string>>();
  const getWords = (id: number) => {
    let w = words.get(id);
    if (!w) words.set(id, (w = wordsOf(texts.get(id) ?? "")));
    return w;
  };
  const parent = new Map<number, number>();
  const root = (id: number): number => {
    const p = parent.get(id) ?? id;
    if (p === id) return id;
    const r = root(p);
    parent.set(id, r);
    return r;
  };
  for (const [a, b] of pairs) if (root(a) !== root(b) && sameText(getWords(a), getWords(b))) parent.set(root(b), root(a));

  const groups = new Map<number, Set<number>>();
  for (const id of new Set(pairs.flat())) {
    const r = root(id);
    groups.set(r, (groups.get(r) ?? new Set()).add(id));
  }
  return [...groups.values()].filter((g) => g.size > 1).map((g) => [...g].sort((x, y) => x - y));
}
