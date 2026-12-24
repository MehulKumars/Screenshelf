import { foldOcr, normalize } from "./text";
import type { OcrLine, RawAnalysis } from "./types";

const CLOCK = /^[^\p{L}]{0,3}\d{1,2}[:.]\d{2}(\s?[ap]m)?\b/iu;
const STATUS = /^(\d{1,3}\s?%|[45]g\+?|lte|volte|vowifi|vo|wi-?fi|\d{1,3}(\.\d+)?\s?[km]b\/s|sos|no service|airtel|jio|vi|bsnl)$/i;

/** Clock, battery and signal text at the very top of a phone screenshot. */
function isStatusBar(line: OcrLine, aspect: number): boolean {
  // Phones put the status bar within about 0.14 screen widths of the top, notch included.
  if (line.y + line.h / 2 > 0.14 / aspect) return false;
  const t = line.t.trim();
  return CLOCK.test(t) || t.split(/\s+/).every((w) => STATUS.test(w) || /^[^\p{L}]*$/u.test(w));
}

function overlap(a: OcrLine, b: OcrLine): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / Math.min(a.w * a.h, b.w * b.h);
}

/**
 * Tidies raw recogniser output: drops empty and doubtful lines, the status bar, and repeats.
 * Repeats come from the overlap between tiles on tall screenshots, from running two scripts over the
 * same picture, and from an iOS 27 fault that returns one line both whole and in pieces.
 */
export function cleanLines(raw: OcrLine[], width: number, height: number): OcrLine[] {
  const aspect = height / Math.max(width, 1);
  const candidates = raw
    .filter((l) => l.t.trim() && l.w > 0 && l.h > 0 && (l.c ?? 1) >= 0.3)
    .filter((l) => !(aspect > 1.4 && isStatusBar(l, aspect)))
    .sort((a, b) => b.t.length * (b.c ?? 0.8) - a.t.length * (a.c ?? 0.8));

  const kept: OcrLine[] = [];
  for (const line of candidates) {
    const text = foldOcr(normalize(line.t)).replace(/\s+/g, "");
    const repeat = kept.some((k) => {
      const o = overlap(k, line);
      if (o < 0.5) return false;
      const other = foldOcr(normalize(k.t)).replace(/\s+/g, "");
      return o > 0.8 || other.includes(text);
    });
    if (!repeat) kept.push(line);
  }

  // Reading order: rows first, then left to right within a row.
  kept.sort((a, b) => a.y - b.y);
  const rows: OcrLine[][] = [];
  for (const line of kept) {
    const row = rows.at(-1);
    const first = row?.[0];
    if (row && first && line.y + line.h / 2 < first.y + first.h && Math.abs(line.y - first.y) < first.h * 0.6) row.push(line);
    else rows.push([line]);
  }
  return rows.flatMap((r) => r.sort((a, b) => a.x - b.x));
}

/** The digits in a word from the Hindi reader. It mixes in lookalikes from other scripts, and each of those could be any digit. */
const digitsLike = (t: string) => t.replace(/[^\d\u0966-\u096f\u09e6-\u09ef]/g, "").replace(/[^\d]/g, "\\d");

/**
 * Puts rupee signs back. Android's Latin reader does not know the sign and reads ₹815 as "7815", "T815" or plain "815",
 * which is a wrong price, not just an untidy one. Its Hindi reader does see the sign, so where both looked at the same
 * spot and agree on the digits after it, the sign goes back. The digits themselves always come from the Latin reader.
 */
export function restoreRupees(lines: OcrLine[], prices: RawAnalysis["prices"]): OcrLine[] {
  if (!prices?.length) return lines;
  return lines.map((l) => {
    const here = prices.filter((p) => p.y > l.y && p.y < l.y + l.h);
    const at = l.wx;
    if (!at || !here.length || !/\d/.test(l.t)) return l;
    const words = l.t.split(" ");
    let changed = false;
    for (const p of here) {
      const i = words.findIndex((_, n) => p.x > at[n * 2]! && p.x < at[n * 2]! + at[n * 2 + 1]!);
      const word = words[i];
      const amount = digitsLike(p.t);
      if (!word || !amount || word.startsWith("₹")) continue;
      const digits = word.replace(/\D/g, "");
      const rest = word.replace(/^\D+/, "");
      // Only ₹ itself is believed on its own. If the Hindi reader saw some other sign, the Latin one must have stumbled too.
      if ((p.t.startsWith("₹") || rest !== word) && new RegExp(`^${amount}$`).test(digits)) words[i] = `₹${rest}`;
      else if (new RegExp(`^[27]${amount}$`).test(digits)) words[i] = `₹${rest.slice(1)}`;
      else continue;
      changed = true;
    }
    return changed ? { ...l, t: words.join(" ") } : l;
  });
}
