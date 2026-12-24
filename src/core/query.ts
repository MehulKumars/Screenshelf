import { conceptsFor, isConcept, MAX_PHRASE, singulars } from "./concepts";
import { relatedWords } from "./related";
import { FILLER, normalize, STOPWORDS, tokenize } from "./text";

export type VariantKind = "exact" | "form" | "typo" | "concept" | "related";

/** One way of satisfying part of a search. */
export interface Variant {
  text: string;
  kind: VariantKind;
  weight: number;
  prefix?: boolean;
  /** For phrases: every word appears somewhere, not necessarily together. */
  anywhere?: boolean;
}

/** One idea in the search, for example "flight", and every way a screenshot could express it. */
export interface TermGroup {
  term: string;
  variants: Variant[];
}

export interface DateFilter {
  from: number;
  to: number;
  /** What the person typed, shown as a removable chip. */
  label: string;
}

export interface Query {
  groups: TermGroup[];
  date: DateFilter | null;
  hasLink: boolean;
  favourite: boolean;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, couple: 2, few: 3 };

const day = (y: number, m: number, d: number) => new Date(y, m, d).getTime();
const NAMES = new RegExp(`\\b(?:${[...MONTHS, ...DAYS].join("|")})\\b`, "g");
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sentence = (s: string) => capital(s.replace(NAMES, capital));

/** Finds a time expression, returning the filter and the text with that expression removed. */
export function extractDate(input: string, now: Date): { date: DateFilter | null; rest: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const END = Number.MAX_SAFE_INTEGER;

  const take = (re: RegExp, build: (match: RegExpExecArray) => [number, number] | null) => {
    const match = re.exec(input);
    if (!match) return null;
    const range = build(match);
    if (!range) return null;
    const words = match[0].trim().replace(/^(from|in|on|during|since|of)\s+(the\s+)?/, "");
    const label = match[0].trim().startsWith("since") ? `since ${words}` : words;
    return {
      date: { from: range[0], to: range[1], label: sentence(label) },
      rest: (input.slice(0, match.index) + " " + input.slice(match.index + match[0].length)).trim(),
    };
  };

  const count = (s: string) => NUMBER_WORDS[s] ?? Number(s);
  const back = (n: number, unit: string): number =>
    unit.startsWith("day") ? day(y, m, d - n)
    : unit.startsWith("week") ? day(y, m, d - 7 * n)
    : unit.startsWith("month") ? new Date(y, m - n, Math.min(d, 28)).getTime()
    : day(y - n, m, d);

  const lead = "(?:\\b(?:from|in|on|during|of)\\s+(?:the\\s+)?)?";
  const months = MONTHS.map((name) => (name.length > 4 ? `${name}|${name.slice(0, 3)}` : name)).join("|") + "|sept";
  const monthIndex = (s: string) => MONTHS.findIndex((name) => name.startsWith(s.slice(0, 3)));

  return (
    take(new RegExp(`${lead}\\btoday\\b`), () => [day(y, m, d), END]) ??
    take(new RegExp(`${lead}\\b(?:day before yesterday)\\b`), () => [day(y, m, d - 2), day(y, m, d - 1)]) ??
    take(new RegExp(`${lead}\\byesterday\\b`), () => [day(y, m, d - 1), day(y, m, d)]) ??
    take(new RegExp(`${lead}\\b(?:last|past)\\s+(\\d{1,3}|two|three|four|five|six|seven|ten|few|couple(?: of)?)\\s+(days?|weeks?|months?|years?)\\b`), (r) => [
      back(count(r[1]!.split(" ")[0]!), r[2]!), END,
    ]) ??
    take(new RegExp(`${lead}\\b(\\d{1,3}|a|an|one|two|three|four|five|six|seven|ten|few|couple(?: of)?)\\s+(days?|weeks?|months?|years?)\\s+ago\\b`), (r) => {
      const n = count(r[1]!.split(" ")[0]!);
      const at = back(n, r[2]!);
      // "Two weeks ago" is a rough memory, so allow slack either side that grows with the unit.
      const slack = (r[2]!.startsWith("day") ? 1 : r[2]!.startsWith("week") ? 4 : r[2]!.startsWith("month") ? 20 : 120) * 86_400_000;
      return [at - slack, at + slack];
    }) ??
    take(new RegExp(`${lead}\\b(this|last)\\s+(week|month|year)\\b`), (r) => {
      const last = r[1] === "last";
      if (r[2] === "week") {
        const monday = d - ((now.getDay() + 6) % 7);
        return last ? [day(y, m, monday - 7), day(y, m, monday)] : [day(y, m, monday), END];
      }
      if (r[2] === "month") return last ? [day(y, m - 1, 1), day(y, m, 1)] : [day(y, m, 1), END];
      return last ? [day(y - 1, 0, 1), day(y, 0, 1)] : [day(y, 0, 1), END];
    }) ??
    // "May" and "march" are ordinary words, so months need a lead-in or a year.
    take(new RegExp(`\\b(from|in|during|since)\\s+(${months})(?:\\s+(20\\d\\d))?\\b|\\b(${months})\\s+(20\\d\\d)\\b`), (r) => {
      const month = monthIndex(r[2] ?? r[4]!);
      const given = r[3] ?? r[5];
      const year = given ? Number(given) : month > m ? y - 1 : y;
      return [day(year, month, 1), r[1] === "since" ? END : day(year, month + 1, 1)];
    }) ??
    take(/\b(from|in|during|since)\s+(20\d\d)\b/, (r) => {
      const year = Number(r[2]);
      return [day(year, 0, 1), r[1] === "since" ? END : day(year + 1, 0, 1)];
    }) ??
    take(new RegExp(`\\b(?:on|from|last)\\s+(${DAYS.join("|")})\\b`), (r) => {
      const diff = ((now.getDay() - DAYS.indexOf(r[1]!) + 6) % 7) + 1;
      return [day(y, m, d - diff), day(y, m, d - diff + 1)];
    }) ?? { date: null, rest: input }
  );
}

/** Simple English word forms, so "booking" finds "booked" without needing a stemmer in the index. */
export function wordForms(w: string): string[] {
  if (!/^[a-z]{3,}$/.test(w)) return [];
  const out = new Set<string>(singulars(w));
  if (!w.endsWith("s")) out.add(/(?:x|ch|sh|z)$/.test(w) ? w + "es" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ies" : w + "s");
  const stem = w.length > 5 && w.endsWith("ing") ? w.slice(0, -3) : w.length > 4 && w.endsWith("ed") ? w.slice(0, -2) : null;
  if (stem && stem.length > 2) {
    for (const s of [stem, stem + "e", stem + "ed", stem + "ing", stem + "s"]) out.add(s);
    if (stem.at(-1) === stem.at(-2)) out.add(stem.slice(0, -1));
  } else if (!w.endsWith("s")) {
    const base = w.endsWith("e") ? w.slice(0, -1) : w;
    out.add(base + "ing");
    out.add(base + "ed");
  }
  out.delete(w);
  return [...out];
}

function expand(term: string, isLast: boolean): TermGroup {
  const variants = new Map<string, Variant>();
  const add = (v: Variant) => {
    const had = variants.get(v.text);
    if (!had || had.weight < v.weight) variants.set(v.text, v);
  };
  const single = !term.includes(" ");

  // Two letters or fewer would match half the library as a prefix.
  add({ text: term, kind: "exact", weight: 1, prefix: single && (isLast ? term.length > 1 : term.length > 3) });
  if (!single) add({ text: term + " ", kind: "form", weight: 0.8, anywhere: true });
  if (single) for (const f of wordForms(term)) add({ text: f, kind: "form", weight: 0.9 });
  for (const c of conceptsFor(term)) add({ text: c, kind: "concept", weight: 0.55 });
  if (single) {
    for (const r of relatedWords(term, 10)) {
      if (STOPWORDS.has(r.word)) continue;
      add({ text: r.word, kind: "related", weight: 0.5 * r.sim });
    }
  }
  return { term, variants: [...variants.values()] };
}

/** Turns what someone typed or said into something the index can answer. */
export function parseQuery(input: string, now: Date = new Date()): Query {
  let rest = normalize(input)
    .replace(/['’]/g, "")
    .replace(/(\d),(?=\d)/g, "$1") // "1,250" and "1250" are the same search
    .replace(/\bnext (?:week|month|year)\b/g, " ") // Screenshots are only ever from the past
    .replace(/\s+/g, " ")
    .trim();

  const flag = (re: RegExp) => {
    if (!re.test(rest)) return false;
    rest = rest.replace(re, " ").trim();
    return true;
  };
  const hasLink = flag(/\b(?:with|has|having|containing)\s+(?:a\s+|an\s+)?(?:links?|urls?)\b/);
  const favourite = flag(/\b(?:my\s+)?(?:favou?rites?|favou?rited|starred)\b/);

  const { date, rest: without } = extractDate(rest, now);
  const all = tokenize(without);
  const meaningful = all.filter((t) => !STOPWORDS.has(t) && !FILLER.has(t));
  // "The Who" or "photo" on its own is still a search, so never filter down to nothing.
  const kept = meaningful.length || date || hasLink || favourite ? meaningful : all;

  const terms: string[] = [];
  for (let i = 0; i < kept.length; ) {
    let size = Math.min(MAX_PHRASE, kept.length - i);
    while (size > 1 && !isConcept(kept.slice(i, i + size).join(" "))) size--;
    terms.push(kept.slice(i, i + size).join(" "));
    i += size;
  }

  const unique = [...new Set(terms)].slice(0, 8);
  return { groups: unique.map((t, i) => expand(t, i === unique.length - 1)), date, hasLink, favourite };
}

export function isEmptyQuery(q: Query): boolean {
  return !q.groups.length && !q.date && !q.hasLink && !q.favourite;
}
