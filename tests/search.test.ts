import { beforeAll, describe, expect, it } from "vitest";
import { highlight } from "@/core/highlight";
import { parseQuery } from "@/core/query";
import { NOW, sampleLibrary } from "./fixtures";

type Sample = Awaited<ReturnType<typeof sampleLibrary>>;
let s: Sample;
beforeAll(async () => void (s = await sampleLibrary()));

const find = async (q: string) => s.searcher.search(parseQuery(q, NOW));
const names = async (q: string) => (await find(q)).results.map((r) => r.shot.assetId);

describe("finds the right screenshot first", () => {
  it.each([
    // The word itself is on the screen
    ["laptop", "laptop"], ["paneer", "recipe"], ["otp", "otp"], ["sharma medical", "payment"], ["electricity bill november", "electricity-bill"],
    ["wifi password", "wifi"], ["concert tickets", "concert"], ["job at game studio", "job"], ["map to garden", "map"], ["design colours", "palette"],
    // It is not: only related words are
    ["shoes", "sneakers"], ["footwear", "sneakers"], ["house for rent", "flat"], ["song", "song"], ["blood report", "blood-test"], ["train to mumbai", "train-ticket"],
    ["bitcoin wallet", "recovery"], ["exercise", "workout"],
    // Hindi, and Hindi typed in English letters
    ["बैठक", "hindi-notice"], ["पानी", "hindi-notice"], ["paisa", "payment"], ["makaan", "flat"],
    // Nothing but a picture
    ["cat", "cat"], ["kitten", "cat"], ["sunset", "beach"],
    // Mistakes
    ["sneekers", "sneakers"], ["electricty bill", "electricity-bill"], ["haemoglobn", "blood-test"],
    // Numbers, however they are written
    ["1250", "payment"], ["1,250", "payment"], ["124990", "laptop"], ["9811104527", "flat"],
    // The way people talk
    ["show me that screenshot of the shoes I wanted to buy", "sneakers"], ["find the picture of my boarding pass from this month", "boarding-pass-again"],
    ["meeting next week with publisher", "meeting"],
  ])("%s", async (q, expected) => {
    expect((await names(q))[0]).toBe(expected);
  });

  it("finds a boarding pass that never says flight", async () => {
    expect((await names("flight")).slice(0, 2).sort()).toEqual(["boarding-pass", "boarding-pass-again"]);
  });
  it("finds food for a Hinglish word", async () => {
    expect((await names("khana")).sort()).toEqual(["food-order", "recipe"]);
  });
  it("returns nothing rather than something random", async () => {
    expect(await names("zebra")).toEqual([]);
    expect(await names("")).toEqual([]);
  });
  it("matches while a word is still being typed", async () => {
    expect((await names("elec"))[0]).toBe("electricity-bill");
  });
  it("puts exact answers above related ones", async () => {
    const r = (await find("concert tickets")).results.map((x) => x.direct);
    expect(r).toEqual([...r].sort((a, b) => Number(b) - Number(a)));
  });
  it("does not treat a real word as a typo", async () => {
    expect((await find("flight")).corrected).toEqual([]);
    expect((await find("sneekers")).corrected).toEqual([{ from: "sneekers", to: "sneakers" }]);
  });
  it.each(['"', "'", "AND", "OR NOT", "a*", "title:x", "((", "%_", "🙂", "\u0000", "x".repeat(5000)])("survives %j", async (q) => {
    await expect(find(q)).resolves.toBeDefined();
  });
});

describe("filters", () => {
  it.each([
    ["error this month", ["shader-error", "type-error"]],
    ["from october", ["blood-test", "job", "recipe"]],
    ["with a link", ["concert", "meeting"]],
    ["yesterday", ["meeting"]],
  ])("%s", async (q, expected) => {
    expect((await names(q)).sort()).toEqual(expected);
  });
  it("finds favourites", async () => {
    const id = (await find("laptop")).results[0]!.shot.id;
    await s.library.setFavourite([id], true);
    expect(await names("favourites")).toEqual(["laptop"]);
    await s.library.setFavourite([id], false);
  });
});

describe("dates in searches", () => {
  const range = (q: string) => {
    const d = parseQuery(q, NOW).date;
    return d && [new Date(d.from).toDateString(), d.to > 8e15 ? "now" : new Date(d.to).toDateString(), d.label];
  };
  it.each([
    ["bill from yesterday", "Wed Dec 23 2026", "Thu Dec 24 2026", "Yesterday"],
    ["last week", "Mon Dec 14 2026", "Mon Dec 21 2026", "Last week"],
    ["ticket last month", "Sun Nov 01 2026", "Tue Dec 01 2026", "Last month"],
    ["in march", "Sun Mar 01 2026", "Wed Apr 01 2026", "March"],
    ["march 2025", "Sat Mar 01 2025", "Tue Apr 01 2025", "March 2025"],
    ["in 2025", "Wed Jan 01 2025", "Thu Jan 01 2026", "2025"],
    ["on monday", "Mon Dec 21 2026", "Tue Dec 22 2026", "Monday"],
    ["last 3 days", "Mon Dec 21 2026", "now", "Last 3 days"],
    ["since june", "Mon Jun 01 2026", "now", "Since June"],
  ])("%s", (q, from, to, label) => expect(range(q)).toEqual([from, to, label]));

  it("leaves ordinary words alone", () => {
    expect(range("may the force")).toBeNull();
    expect(range("march past parade")).toBeNull();
    expect(parseQuery("receipt from last month", NOW).groups.map((g) => g.term)).toEqual(["receipt"]);
  });
});

describe("highlighting", () => {
  it("points at the words that matched", async () => {
    const { groups, results } = await find("footwear");
    const id = results[0]!.shot.id;
    const h = highlight((await s.library.linesFor([id])).get(id)!, groups);
    expect(h.line!.t).toContain("Sneakers");
    expect(h.boxes[0]!.w).toBeLessThan(h.line!.w);
  });
  it("finds the amount when only digits were typed", async () => {
    const { groups, results } = await find("1250");
    const id = results[0]!.shot.id;
    expect(highlight((await s.library.linesFor([id])).get(id)!, groups).line!.t).toContain("1,250");
  });
});
