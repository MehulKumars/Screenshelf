import type { TermGroup, VariantKind } from "./query";
import { plainNumbers, tokenize } from "./text";
import type { OcrLine } from "./types";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Highlight {
  /** Every matching word on the screenshot. */
  boxes: Box[];
  /** The line that best explains the match, for the cropped preview. */
  line: OcrLine | null;
}

const STRENGTH: Record<VariantKind, number> = { exact: 4, form: 3.5, typo: 3, concept: 2, related: 1 };

/** Where on the screenshot the search matched. */
export function highlight(lines: OcrLine[], groups: TermGroup[]): Highlight {
  const boxes: Box[] = [];
  let line: OcrLine | null = null;
  let best = 0;

  for (const l of lines) {
    const words = l.t.trim().split(/\s+/);
    // One visible word can hold several index tokens, for example "4:30pm" or "e-ticket".
    const tokens: { t: string; word: number }[] = [];
    words.forEach((w, word) => tokenize(w).forEach((t) => tokens.push({ t, word })));
    words.forEach((w, word) => plainNumbers(w).forEach((t) => tokens.push({ t, word })));

    const hit = new Set<number>();
    let score = 0;
    for (const g of groups) {
      let strongest = 0;
      for (const v of g.variants) {
        const parts = v.text.trim().split(" ");
        if (v.anywhere) {
          const found = tokens.filter((t) => parts.includes(t.t));
          if (found.length) strongest = Math.max(strongest, (STRENGTH[v.kind] * found.length) / parts.length);
          found.forEach((t) => hit.add(t.word));
          continue;
        }
        for (let i = 0; i + parts.length <= tokens.length; i++) {
          const ok = parts.every((p, k) => (v.prefix && k === parts.length - 1 ? tokens[i + k]!.t.startsWith(p) : tokens[i + k]!.t === p));
          if (!ok) continue;
          strongest = Math.max(strongest, STRENGTH[v.kind] * (0.5 + v.weight / 2));
          parts.forEach((_, k) => hit.add(tokens[i + k]!.word));
        }
      }
      score += strongest;
    }
    if (!hit.size) continue;

    for (const i of hit) boxes.push(wordBox(l, words, i));
    const readable = score + Math.min(l.h * 20, 0.5) + Math.min(words.length, 6) * 0.05;
    if (readable > best) [best, line] = [readable, l];
  }
  return { boxes, line };
}

function wordBox(l: OcrLine, words: string[], i: number): Box {
  if (l.wx && l.wx.length === words.length * 2) return { x: l.wx[i * 2]!, y: l.y, w: l.wx[i * 2 + 1]!, h: l.h };
  // No word positions from the recogniser: estimate from character counts.
  const total = words.join(" ").length;
  const before = words.slice(0, i).join(" ").length + (i ? 1 : 0);
  return { x: l.x + (l.w * before) / total, y: l.y, w: (l.w * words[i]!.length) / total, h: l.h };
}

/** Joins neighbouring words on a line into one box, so a phrase is marked once and overlapping boxes never cancel out. */
export function joinBoxes(boxes: Box[], aspect: number): Box[] {
  const out: Box[] = [];
  for (const b of [...boxes].sort((p, q) => p.y - q.y || p.x - q.x)) {
    const last = out.at(-1);
    // Widths and heights are fractions of different lengths; `aspect` (height over width) makes them comparable.
    if (last && Math.abs(last.y - b.y) < b.h * 0.5 && b.x - (last.x + last.w) < b.h * aspect * 0.8) {
      const right = Math.max(last.x + last.w, b.x + b.w);
      const bottom = Math.max(last.y + last.h, b.y + b.h);
      last.y = Math.min(last.y, b.y);
      last.w = right - last.x;
      last.h = bottom - last.y;
    } else out.push({ ...b });
  }
  return out;
}
