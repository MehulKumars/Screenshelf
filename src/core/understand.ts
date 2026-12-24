import { appFromFilename } from "./apps";
import { category, categoryForApp, EVIDENCE_BY_PHRASE, LONGEST_EVIDENCE } from "./categories";
import { extractEntities, findSensitive } from "./entities";
import { cleanLines, restoreRupees } from "./lines";
import { wordRank } from "./related";
import { tintOf } from "./tint";
import { INTERFACE_WORDS, normalize, STOPWORDS, tokenize } from "./text";
import type { CategoryId, Entity, ImageLabel, OcrLine, RawAnalysis, Understanding } from "./types";

/** What a picture label says about the category, used when there is little text to go on. */
const LABEL_CATEGORY: Record<string, CategoryId> = {
  food: "food", cuisine: "food", dish: "food", dessert: "food", cake: "food", coffee: "food", fruit: "food", vegetable: "food",
  shoe: "shopping", footwear: "shopping", sneakers: "shopping", dress: "shopping", jacket: "shopping", bag: "shopping", jewellery: "shopping", furniture: "shopping",
  map: "places", building: "places", beach: "travel", airplane: "travel", train: "travel", vehicle: "travel",
  receipt: "money", document: "documents", games: "games", cartoon: "media", musical_instrument: "media", concert: "events",
};

/** Labels true of nearly every screenshot, so they carry no information. */
const EMPTY_LABELS = new Set(
  ("screenshot text font poster paper number symbol pattern rectangle document line design graphics software web page website display screen " +
    "technology mobile phone electronics material property structure machine consumer_electronics computer computer_monitor flat " +
    "illustrations printed_page").split(" "),
);

function categorise(tokens: string[], app: string | null, entities: Entity[], labels: ImageLabel[], sensitive: string | null): CategoryId {
  const scores = new Map<CategoryId, number>();
  const add = (id: CategoryId, n: number) => scores.set(id, (scores.get(id) ?? 0) + n);

  const seen = new Map<string, number>();
  for (let i = 0; i < tokens.length; i++) {
    let phrase = "";
    for (let n = 0; n < LONGEST_EVIDENCE && i + n < tokens.length; n++) {
      phrase = n ? `${phrase} ${tokens[i + n]}` : tokens[i]!;
      if (EVIDENCE_BY_PHRASE.has(phrase)) seen.set(phrase, (seen.get(phrase) ?? 0) + 1);
    }
  }
  // Repeats count for less each time, so one word used ten times cannot decide the category alone.
  for (const [phrase, count] of seen) {
    for (const e of EVIDENCE_BY_PHRASE.get(phrase)!) add(e.category, e.weight * (1 + 0.35 * Math.min(count - 1, 3)));
  }

  const has = (k: Entity["kind"]) => entities.filter((e) => e.kind === k).length;
  if (has("upi")) add("money", 3);
  if (has("amount") >= 2) add("money", 1);
  if (has("amount") && (scores.get("shopping") ?? 0) >= 2) add("shopping", 1.5);
  if (sensitive === "code" || sensitive === "password" || sensitive === "recovery") add("logins", 5);
  if (sensitive === "id") add("documents", 5);

  const fromApp = categoryForApp(app);
  if (fromApp) add(fromApp, 5);
  for (const l of labels) {
    const id = LABEL_CATEGORY[normalize(l.name).replace(/ /g, "_")];
    if (id) add(id, l.c * (tokens.length < 25 ? 4 : 1));
  }

  let best: CategoryId = "other";
  let top = 0;
  for (const [id, s] of scores) if (s > top) [best, top] = [id, s];
  // Long text collects stray evidence, so it needs a little more of it to be believed.
  return top >= (tokens.length > 120 ? 4 : 3) ? best : "other";
}

function isInterfaceText(t: string): boolean {
  const words = tokenize(t);
  return words.length === 0 || words.every((w) => INTERFACE_WORDS.has(w) || STOPWORDS.has(w) || /^\d+$/.test(w));
}

/**
 * Height of the lettering itself. Readers draw boxes tightly around the ink, so "November" comes out a quarter shorter than
 * "Your bill for" in the same type, only because it has nothing hanging below the line.
 */
function typeSize(l: OcrLine): number {
  if (!/^[\p{Script=Latin}\P{L}]+$/u.test(l.t)) return l.h;
  const up = /[\p{Lu}\dbdfhklit]/u.test(l.t) ? 0.74 : 0.52;
  return l.h / (up + (/[gjpqy,;()]/.test(l.t) ? 0.21 : 0));
}

/** Uses the most prominent real line on the screen. Nothing is generated, so a title can never be wrong about a fact. */
export function chooseTitle(lines: OcrLine[], fallback: string): string {
  const usable = lines.filter((l) => {
    const letters = (l.t.match(/\p{L}/gu) ?? []).length;
    return letters >= 3 && letters / l.t.length > 0.45 && !/#[0-9a-f]{6}\b/i.test(l.t) && l.t.length <= 120 && !isInterfaceText(l.t);
  });
  if (!usable.length) return fallback;

  const heights = usable.map((l) => l.h).sort((a, b) => a - b);
  const median = heights[heights.length >> 1]!;
  const score = (l: OcrLine) => {
    const words = tokenize(l.t).length;
    // Airport codes and the like are set huge but make poor names.
    const code = /^\p{Lu}{2,4}$/u.test(l.t.trim()) ? 2.5 : 0;
    return Math.min(l.h / median, 2.6) * 1.6 - code + (1 - l.y) * 1.2 + (words >= 2 ? 0.8 : 0) + (words >= 3 ? 0.3 : 0) - (/https?:|www\.|@/.test(l.t) ? 1.5 : 0);
  };
  const best = usable.reduce((a, b) => (score(b) > score(a) ? b : a));

  // Headlines often wrap. Join following lines set in the same size, directly underneath.
  let title = best.t.trim();
  let last = best;
  const headline = best.h >= median * 1.15;
  const size = typeSize(best);
  // Other readers give every line in one type the same height, letters hanging below or not.
  const sameType = (l: OcrLine) => {
    const h = l.h / best.h;
    // Beyond this, no difference in letters explains it: the line is simply smaller, like the company under a headline.
    if (h < 0.72 || h > 1.38) return false;
    return Math.abs(h - 1) < 0.04 || Math.abs(typeSize(l) - size) < size * 0.25;
  };
  for (const l of lines.slice(lines.indexOf(best) + 1)) {
    const gap = l.y - (last.y + last.h);
    if (gap > best.h * 0.9 || !sameType(l) || Math.abs(l.x - best.x) > 0.05) break;
    if (/^[₹$€£\d]/.test(l.t.trim()) || (!headline && last.w < 0.55)) break;
    if (title.length > 60) {
      title += "…"; // There was more to the sentence.
      break;
    }
    title += " " + l.t.trim();
    last = l;
  }
  return title.length > 90 ? title.slice(0, 88).replace(/\s+\S*$/, "") + "…" : title;
}

/** Words that set this screenshot apart: repeated or prominent, and uncommon in everyday English. */
function keywords(lines: OcrLine[], limit: number): string[] {
  const stats = new Map<string, { n: number; size: number; proper: boolean }>();
  for (const l of lines) {
    const raw = l.t.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
    for (const word of raw) {
      const w = normalize(word);
      if (w.length < 4 || w.length > 20 || /\d/.test(w) || STOPWORDS.has(w) || INTERFACE_WORDS.has(w)) continue;
      const s = stats.get(w) ?? { n: 0, size: 0, proper: false };
      s.n++;
      s.size = Math.max(s.size, l.h);
      s.proper ||= /^\p{Lu}/u.test(word);
      stats.set(w, s);
    }
  }
  const biggest = Math.max(...[...stats.values()].map((s) => s.size), 1e-6);
  return [...stats]
    // A word said once in the small print is not what the picture is about.
    .filter(([, s]) => s.n > 1 || s.size > biggest * 0.75)
    .map(([w, s]) => {
      const rank = wordRank(w);
      // Unknown words are usually names and brands when capitalised, and recognition mistakes when not.
      const rarity = rank === null ? (s.proper && (s.n > 1 || s.size > biggest * 0.6) ? 1 : 0) : Math.log2(1 + rank) / 15;
      return { w, score: rarity * (1 + Math.log2(s.n)) * (0.5 + s.size / biggest) };
    })
    .filter((k) => k.score > 0.72)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((k) => k.w);
}

export interface UnderstandInput {
  raw: RawAnalysis;
  width: number;
  height: number;
  filename: string;
}

/** Works out the title, category, tags and everything else from what the native reader found. */
export function understand({ raw, width, height, filename }: UnderstandInput): Understanding {
  const lines = cleanLines(restoreRupees(raw.lines, raw.prices), width, height);
  const text = lines.map((l) => l.t).join("\n");
  const tokens = tokenize(text);
  const app = appFromFilename(filename);
  const entities = extractEntities(text);
  const sensitive = findSensitive(text);
  // With plenty of words to go on, a picture label has to be certain. Otherwise a yellow bill gets tagged "sky".
  const sure = tokens.length > 25 ? 0.85 : 0.6;
  const labels = raw.labels.filter((l) => l.c >= sure && !EMPTY_LABELS.has(normalize(l.name).replace(/ /g, "_")));
  const id = categorise(tokens, app, entities, labels, sensitive);

  const tags = new Set<string>();
  for (const m of text.matchAll(/(?<![\w&])#([\p{L}][\p{L}\p{N}\p{M}_]{2,29})/gu)) if (!/^[0-9a-f]{6}$/i.test(m[1]!)) tags.add(normalize(m[1]!));
  for (const l of labels.slice(0, 4)) tags.add(normalize(l.name).replace(/_/g, " "));
  if (entities.some((e) => e.kind === "link")) tags.add("link");
  if (entities.some((e) => e.kind === "phone")) tags.add("phone number");
  // Keywords of a sensitive screenshot could be the secret itself.
  if (sensitive !== "recovery" && sensitive !== "password") for (const k of keywords(lines, 4)) tags.add(k);

  const labelTitle = labels[0] ? labels[0].name.charAt(0).toUpperCase() + labels[0].name.slice(1).replace(/_/g, " ") : null;
  const fallback = labelTitle ?? (app ? `${app} screenshot` : id === "other" ? "Screenshot" : category(id).name);
  const safeTitle = sensitive === "recovery" ? "Recovery phrase" : sensitive === "password" ? "Password" : null;

  return { title: safeTitle ?? chooseTitle(lines, fallback), category: id, tags: [...tags].slice(0, 12), app, text, lines, entities, sensitive, tint: tintOf(raw.grid) };
}
