/** Types with a person's rhythm and leaves a mark for each key, which the sound track follows. */
export const type = (k, from, text, per = 0.085) => [...text].map((c, i) => [from + i * per + (i % 3 === 1 ? 0.018 : 0), async () => { k.mark("key"); await k.app.page().keyboard.type(c); }]);
const tap = (k, from, where) => [
  [from - 0.24, async () => { const p = await where(); k.p = p; k.finger(p.x, p.y, 0.01); }],
  ...[0.4, 0.8, 1].map((o, i) => [from - 0.1 + i / 30, () => k.finger(k.p.x, k.p.y, o)]),
  [from, async () => { k.mark("tap"); await k.pointer("down", k.p); }],
  [from + 0.09, () => k.pointer("up", k.p)],
  ...[0.7, 0.4, 0.15, 0].map((o, i) => [from + 0.14 + i / 30, () => k.finger(k.p.x, k.p.y, o)]),
];
/** A finger pulling from one place to another, letting go while still moving. */
const drag = (k, from, len, a, b) => [
  ...[0.3, 0.7, 1].map((o, i) => [from - 0.12 + i / 30, () => k.finger(a.x, a.y, o)]),
  [from, async () => { k.mark("drag"); await k.pointer("down", a); }],
  ...Array.from({ length: Math.round(len * 30) }, (_, i) => {
    const e = ((i + 1) / Math.round(len * 30)) ** 1.35;
    const p = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
    return [from + (i + 1) / 30, async () => { k.finger(p.x, p.y, 1); await k.pointer("move", p); }];
  }),
  [from + len + 1 / 30, () => k.pointer("up", b)],
  ...[0.6, 0.3, 0].map((o, i) => [from + len + (i + 1) / 30, () => k.finger(b.x, b.y, o)]),
];
/** A flick: the page follows the finger, then coasts to a stop `far` pixels down. */
const flick = (k, from, a, far) => [
  ...[0.3, 0.7, 1].map((o, i) => [from - 0.12 + i / 30, () => k.finger(a.x, a.y, o)]),
  [from, () => k.mark("drag")],
  ...Array.from({ length: 60 }, (_, i) => {
    const t = (i + 1) / 30, gone = far * (1 - Math.exp(-3.1 * t)) * Math.min(1, 0.35 + t * 2.2);
    return [from + t, async () => {
      const held = t < 0.24;
      k.finger(a.x, a.y - Math.min(gone, 230), held ? 1 : Math.max(0, 1 - (t - 0.24) * 9));
      await k.scrollTo({ x: 208, y: 420 }, gone);
    }];
  }),
];
const order = (steps) => steps.flat(1).sort((a, b) => a[0] - b[0]);

const keys = (k, from, n, per) => Array.from({ length: n }, (_, i) => [from + i * per, () => k.mark("key")]);

export const scenes = {
  opening: {
    page: "cards.html", length: 10, plan: { mode: "opening" },
    script: (k) => order([[[1, () => k.mark("line")], [6, () => k.mark("hit")], [8, () => k.mark("title")]], keys(k, 5, 5, 0.11)]),
  },
  end: { page: "cards.html", length: 5.5, plan: { mode: "end" }, script: (k) => order([keys(k, 1, 34, 0.042)]) },
  // One long take: three searches, then opening the last result.
  ask: {
    length: 16,
    plan: {
      enter: 0,
      floors: [{ at: 0, color: "#000000" }, { at: 0.001, color: "#0d5a49" }, { at: 5, color: "#d6cec1" }, { at: 8, color: "#12395c" }],
      words: [
        { at: 3.4, until: 5, rows: ["Ask in", "Hinglish"] },
        { at: 5.2, until: 8, rows: ["Spell it", "wrong"], ink: "#16130f" },
        { at: 8.2, until: 11, rows: ["Get close", "enough"] },
        { at: 12.2, until: 14.1, rows: ["Copy", "anything", "off it"] },
      ],
      camera: [
        { at: 0, x: 960, y: 540, z: 1 },
        { at: 0.85, len: 0.8, x: 1435, y: 905, z: 2.5 },
        { at: 2.15, len: 0.7, x: 1435, y: 262, z: 2.5 },
        { at: 3.15, len: 0.8, x: 960, y: 540, z: 1 },
        { at: 13.7, len: 0.8, x: 1435, y: 640, z: 2.35 },
      ],
    },
    script: (k) => order([
      tap(k, 1, () => k.find("Search your screenshots")),
      type(k, 1.5, "paisa"),
      tap(k, 5.1, () => k.find("Clear")),
      type(k, 5.5, "sneekers", 0.075),
      tap(k, 8.1, () => k.find("Clear")),
      type(k, 8.5, "flight"),
      tap(k, 11, () => k.find(/Matched:/)),
      drag(k, 12.3, 0.34, { x: 208, y: 700 }, { x: 208, y: 330 }),
      tap(k, 14.8, () => k.find("Copy", { last: true, text: true })),
    ]),
  },

  shelf: {
    length: 6,
    plan: {
      floors: [{ at: 0, color: "#12395c" }, { at: 0.001, color: "#c8b6f2" }],
      words: [{ at: 0.3, until: 5.7, rows: ["Sorted", "for you"], ink: "#1b1330" }],
    },
    before: async (k) => {
      await k.press("Shelf");
      await k.skip(1200);
    },
    script: (k) => order([flick(k, 1.5, { x: 230, y: 640 }, 430), tap(k, 4.5, () => k.find(/^Food/, { last: true }))]),
  },

  tidy: {
    length: 4,
    plan: {
      floors: [{ at: 0, color: "#c8b6f2" }, { at: 0.001, color: "#e5533a" }],
      words: [{ at: 0.3, until: 3.7, rows: ["Clears out", "the junk"] }],
    },
    before: async (k) => {
      await k.press("Shelf");
      await k.skip(900);
      await k.press(/^Tidy up/);
      await k.skip(1400);
    },
    script: (k) => order([tap(k, 2, () => k.find(/^Delete \d/, { last: true, text: true }))]),
  },

  private: {
    length: 6,
    plan: {
      floors: [{ at: 0, color: "#e5533a" }, { at: 0.001, color: "#000000" }],
      words: [{ at: 0.3, until: 2.95, rows: ["Passwords", "stay covered"], size: 152 }, { at: 3, until: 5.8, rows: ["Nothing leaves", "your phone"], size: 152 }],
    },
    before: async (k) => {
      await k.press("Search your screenshots");
      await k.app.page().keyboard.type("wifi password");
      await k.skip(1200);
    },
    script: (k) => order([tap(k, 1.5, () => k.find(/, private/, { last: true })), tap(k, 4, () => k.find("Vault", { last: true }))]),
  },
};
