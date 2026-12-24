import { isConcept } from "@/core/concepts";
import { type Query, isEmptyQuery, type TermGroup, type Variant } from "@/core/query";
import { wordRank } from "@/core/related";
import { editDistance, foldOcr } from "@/core/text";
import type { Db, Param } from "./driver";
import { type Shot, SHOT_COLUMNS, type ShotRow, toShot } from "./library";

export interface SearchResult {
  shot: Shot;
  /** True when it contains what was asked for, false when it is only about something similar. */
  direct: boolean;
}

export interface SearchOutcome {
  results: SearchResult[];
  /** The groups actually used, including any spelling corrections. Pass these to `highlight`. */
  groups: TermGroup[];
  /** Spelling corrections worth telling the person about. */
  corrected: { from: string; to: string }[];
}

/** How much a match counts by where it was found: title, tags, note, app, body. */
const COLUMN_WEIGHTS = "10.0, 5.0, 8.0, 5.0, 1.5";

const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;

function match(v: Variant): string {
  if (v.anywhere) return v.text.trim().split(" ").map(quote).join(" AND ");
  return quote(v.text) + (v.prefix ? "*" : "");
}

export class Searcher {
  private vocab: Map<number, string[]> | null = null;
  constructor(private readonly db: Db) {}

  /** Call after the index changes so spelling correction knows about new words. */
  invalidate() {
    this.vocab = null;
  }

  async search(q: Query, limit = 200): Promise<SearchOutcome> {
    if (isEmptyQuery(q)) return { results: [], groups: [], corrected: [] };

    const filters = ["s.away_at IS NULL"];
    const filterParams: Param[] = [];
    if (q.date) {
      filters.push("s.taken_at >= ? AND s.taken_at < ?");
      filterParams.push(q.date.from, q.date.to);
    }
    if (q.hasLink) filters.push("s.has_link = 1");
    if (q.favourite) filters.push("s.favourite = 1");
    const where = "WHERE " + filters.join(" AND ");

    if (!q.groups.length) {
      const rows = await this.db.all<ShotRow>(`SELECT ${SHOT_COLUMNS} FROM shots s ${where} ORDER BY s.taken_at DESC LIMIT ?`, ...filterParams, limit);
      return { results: rows.map((r) => ({ shot: toShot(r), direct: true })), groups: [], corrected: [] };
    }

    const { groups, corrected } = await this.fixSpelling(q.groups);
    const variants = groups.flatMap((g, i) =>
      g.variants.map((v) => ({ g: i, w: v.weight, d: v.kind === "exact" || v.kind === "form" || v.kind === "typo" ? 1 : 0, m: match(v) })),
    );

    // One statement does everything, so only finished results cross from native code.
    //   hits:   every way each idea in the search was matched, scored by how rare and how prominent the match is
    //   ideas:  the best match for each idea, with a little extra when several related words agree
    //   scored: the total, reduced when some ideas are missing
    const rows = await this.db.all<ShotRow & { score: number; matched: number; direct: number }>(
      `WITH variants AS MATERIALIZED (
         SELECT value ->> 'g' g, value ->> 'w' w, value ->> 'd' d, value ->> 'm' m FROM json_each(?)
       ), hits AS MATERIALIZED (
         SELECT f.rowid id, v.g, v.d, v.w * (0.35 + (-bm25(shots_fts, ${COLUMN_WEIGHTS})) / (4.0 - bm25(shots_fts, ${COLUMN_WEIGHTS}))) score
         FROM variants v CROSS JOIN shots_fts f WHERE shots_fts MATCH v.m
       ), ideas AS (
         SELECT id, g, max(score) * (1.0 + 0.12 * min(count(*) - 1, 4)) score, max(d) d FROM hits GROUP BY id, g
       ), scored AS (
         SELECT id, count(*) matched, sum(d) direct, sum(score) * (count(*) * 1.0 / ?) score FROM ideas GROUP BY id
       )
       SELECT ${SHOT_COLUMNS}, c.matched, c.direct,
         c.score * (1.0 + 0.12 / (1.0 + max(0, ? - s.taken_at) / 2592000000.0)) * (1.0 + 0.1 * s.favourite) score
       FROM scored c JOIN shots s ON s.id = c.id ${where}
       ORDER BY score DESC, s.taken_at DESC LIMIT ?`,
      JSON.stringify(variants), groups.length, Date.now(), ...filterParams, limit,
    );

    const best = rows[0]?.score ?? 0;
    const results = rows
      // Something that says one of the words is worth showing. Something only vaguely similar has to compete.
      .filter((r) => r.matched * 2 >= groups.length && r.score >= best * (r.direct ? 0.15 : 0.6))
      .map((r) => ({ shot: toShot(r), direct: r.direct === groups.length }));
    // Exact answers first, then things that are only related.
    return { results: [...results.filter((r) => r.direct), ...results.filter((r) => !r.direct)], groups, corrected };
  }

  /** Other screenshots that share this one's most telling tags. */
  async similar(id: number, tags: string[], limit = 12): Promise<Shot[]> {
    const useful = tags.filter((t) => t !== "link" && t !== "phone number").slice(0, 6);
    if (!useful.length) return [];
    const match = useful.map((t) => `{title tags body} : ${quote(t)}`).join(" OR ");
    const rows = await this.db.all<ShotRow>(
      `SELECT ${SHOT_COLUMNS} FROM shots_fts f JOIN shots s ON s.id = f.rowid
       WHERE shots_fts MATCH ? AND s.id <> ? AND s.away_at IS NULL ORDER BY bm25(shots_fts, ${COLUMN_WEIGHTS}) LIMIT ?`,
      match, id, limit,
    );
    return rows.map(toShot);
  }

  /** Adds near spellings for words the library does not contain, whether the typo is in the search or in the recognised text. */
  private async fixSpelling(groups: TermGroup[]): Promise<Pick<SearchOutcome, "groups" | "corrected">> {
    const corrected: SearchOutcome["corrected"] = [];
    const out = await Promise.all(
      groups.map(async (g) => {
        const term = g.term;
        if (term.includes(" ") || term.length < 4 || /^\d+$/.test(term)) return g;
        const known = await this.db.first("SELECT 1 FROM shots_vocab WHERE term >= ? AND term < ? LIMIT 1", term, term + "\u{10ffff}");
        if (known) return g;

        // A real word is not a typo, so "flight" must not become "light". It may still have been misread as "f1ight".
        const real = isConcept(term) || wordRank(term) !== null;
        const max = real ? 0.5 : term.length >= 8 ? 2 : 1;
        const folded = foldOcr(term);
        const near: { word: string; d: number }[] = [];
        const vocab = await this.words();
        for (let len = term.length - Math.ceil(max); len <= term.length + Math.ceil(max); len++) {
          for (const word of vocab.get(len) ?? []) {
            const d = foldOcr(word) === folded ? 0.5 : real ? 9 : editDistance(term, word, max);
            if (d <= max) near.push({ word, d });
          }
        }
        near.sort((a, b) => a.d - b.d);
        const picks = near.slice(0, 5);
        if (picks[0] && !real) corrected.push({ from: term, to: picks[0].word });
        return { term, variants: [...g.variants, ...picks.map((p) => ({ text: p.word, kind: "typo" as const, weight: 0.85 - p.d * 0.12 }))] };
      }),
    );
    return { groups: out, corrected };
  }

  private async words(): Promise<Map<number, string[]>> {
    if (this.vocab) return this.vocab;
    const rows = await this.db.all<{ term: string }>("SELECT term FROM shots_vocab WHERE length(term) BETWEEN 3 AND 22 AND term GLOB '*[^0-9]*'");
    const map = new Map<number, string[]>();
    for (const { term } of rows) {
      const list = map.get(term.length);
      if (list) list.push(term);
      else map.set(term.length, [term]);
    }
    return (this.vocab = map);
  }
}
