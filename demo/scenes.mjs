/** Types with a person's rhythm. Silent on purpose: thirty little clicks are thirty reasons to turn the sound off. */
const type = (k, from, text, per) => [...text].map((c, i) => [from + i * per, () => k.app.page().keyboard.type(c)]);
const tap = (k, from, where) => [
  [from - 0.24, async () => { k.p = await where(); k.finger(k.p.x, k.p.y, 0.01); }],
  ...[0.35, 0.75, 1].map((o, i) => [from - 0.1 + i / 30, () => k.finger(k.p.x, k.p.y, o)]),
  [from, () => k.pointer("down", k.p)],
  [from + 0.09, () => k.pointer("up", k.p)],
  ...[0.75, 0.45, 0.2, 0].map((o, i) => [from + 0.14 + i / 30, () => k.finger(k.p.x, k.p.y, o)]),
];
/** A finger pulling from one place to another, letting go while still moving. */
const drag = (k, from, len, a, b) => {
  const n = Math.round(len * 30);
  return [
    ...[0.3, 0.7, 1].map((o, i) => [from - 0.12 + i / 30, () => k.finger(a.x, a.y, o)]),
    [from, () => k.pointer("down", a)],
    ...Array.from({ length: n }, (_, i) => {
      const e = ((i + 1) / n) ** 1.35, p = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
      return [from + (i + 1) / 30, async () => { k.finger(p.x, p.y, 1); await k.pointer("move", p); }];
    }),
    [from + len + 1 / 30, () => k.pointer("up", b)],
    ...[0.6, 0.3, 0].map((o, i) => [from + len + (i + 1) / 30, () => k.finger(b.x, b.y, o)]),
  ];
};
/** A flick: the page follows the finger, then coasts to a stop `far` pixels down. */
const flick = (k, from, a, far) => [
  ...[0.3, 0.7, 1].map((o, i) => [from - 0.12 + i / 30, () => k.finger(a.x, a.y, o)]),
  ...Array.from({ length: 66 }, (_, i) => {
    const t = (i + 1) / 30, gone = far * (1 - Math.exp(-2.5 * t)) * Math.min(1, 0.35 + t * 2.2);
    return [from + t, async () => {
      k.finger(a.x, a.y - Math.min(gone, 230), t < 0.24 ? 1 : Math.max(0, 1 - (t - 0.24) * 9));
      await k.scrollTo({ x: 208, y: 420 }, gone);
    }];
  }),
];
const order = (steps) => steps.flat(1).sort((a, b) => a[0] - b[0]);

const GREEN = "#0d5a49", SAND = "#dccfba", NAVY = "#12395c", LILAC = "#c8b6f2", CORAL = "#e5533a", INK = "#17130f";

export const scenes = {
  opening: { page: "cards.html", length: 10, plan: { mode: "opening" }, script: (k) => [[6.5, () => k.mark("found")], [8, () => k.mark("title")]] },

  // One take: three searches, then opening the last result. The room changes colour the moment each one is found.
  ask: {
    length: 16,
    plan: {
      floors: [{ at: 0, color: "#000000" }, { at: 2.5, color: GREEN, x: 960, y: 430 }, { at: 6.5, color: SAND, ink: INK, x: 520, y: 330 }, { at: 9.5, color: NAVY, x: 1400, y: 330 }],
      words: [
        { at: 3.55, until: 5.75, x: 130, y: 345, size: 268, type: "paisa", from: 0, per: 0.01, sub: "Hinglish works", subAt: 3.8 },
        { at: 5.78, until: 8.75, x: 905, y: 365, size: 222, type: "sneekers", from: 5.85, per: 0.075, sub: "So does bad spelling", subAt: 6.75 },
        { at: 8.78, until: 11.1, x: 130, y: 345, size: 268, type: "flight", from: 8.9, per: 0.085, sub: "Or anything close", subAt: 9.75 },
        { at: 12.7, until: 15.75, x: 130, y: 300, size: 158, rows: ["Copy", "anything", "off it"] },
      ],
      poses: [
        { X: 1500, Y: 1560, fx: 219, fy: 480, s: 0.95, rx: 24, ry: -58, rz: 9 },
        { at: 0, len: 1.25, X: 960, Y: 560, s: 1.03, rx: 9, ry: -25, rz: 2.5, ease: "out" },
        { at: 1, len: 0.95, X: 960, Y: 660, fy: 893, s: 2.75, rx: 25, ry: -13, rz: -2 },
        { at: 2.2, len: 0.9, X: 960, Y: 455, fy: 215, s: 2.25, rx: -11, ry: 13, rz: 1.5 },
        { at: 3.35, len: 0.95, X: 1425, Y: 545, fy: 315, s: 1.36, rx: 6, ry: -21, rz: 1.5 },
        { at: 4.25, len: 1.3, ry: -15, rx: 4, ease: "both" },
        { at: 5.45, len: 1.1, X: 485, Y: 545, s: 1.36, rx: 6, ry: 22, rz: -1.5 },
        { at: 6.9, len: 1.7, ry: 15, rx: 4, ease: "both" },
        { at: 8.45, len: 1.1, X: 1425, Y: 545, s: 1.36, rx: 6, ry: -21, rz: 1.5 },
        { at: 9.6, len: 1.4, ry: -14, rx: 4, ease: "both" },
        { at: 10.95, len: 1, X: 960, Y: 540, fy: 480, s: 1.07, rx: 2, ry: -3, rz: 0 },
        { at: 12.25, len: 1.1, X: 1360, Y: 560, fy: 610, s: 1.72, rx: 9, ry: -21, rz: 2.5 },
        { at: 13, len: 3, s: 1.86, rx: 5, ry: -9, rz: 1, ease: "both" },
      ],
    },
    script: (k) => order([
      tap(k, 1.25, () => k.find("Search your screenshots")),
      type(k, 1.85, "paisa", 0.085),
      tap(k, 5.45, () => k.find("Clear")),
      type(k, 5.85, "sneekers", 0.075),
      tap(k, 8.5, () => k.find("Clear")),
      type(k, 8.9, "flight", 0.085),
      [[2.5, () => k.mark("found")], [6.5, () => k.mark("found")], [9.5, () => k.mark("found")]],
      tap(k, 11, () => k.find(/Matched:/)),
      drag(k, 12.15, 0.36, { x: 208, y: 700 }, { x: 208, y: 330 }),
      tap(k, 14.3, () => k.find("Copy", { last: true, text: true })),
    ]),
  },

  shelf: {
    length: 6,
    plan: {
      phase: 2,
      floors: [{ at: 0, color: NAVY }, { at: 0.001, color: LILAC, ink: "#1b1330", x: 1360, y: 620 }],
      words: [{ at: 0.35, until: 5.75, x: 130, y: 330, size: 196, rows: ["Sorted", "for you"] }],
      poses: [
        { X: 1330, Y: 585, fx: 219, fy: 480, s: 1.3, rx: 50, ry: -4, rz: -36 },
        { at: 0, len: 3.7, rz: -27, rx: 46, ease: "both" },
        { at: 3.45, len: 1.15, X: 1410, Y: 545, fy: 330, s: 1.36, rx: 6, ry: -22, rz: 1.5 },
        { at: 4.6, len: 1.4, s: 1.42, ry: -12, rx: 4, ease: "both" },
      ],
    },
    before: async (k) => {
      await k.press("Shelf");
      await k.skip(1200);
    },
    script: (k) => order([flick(k, 0.95, { x: 230, y: 640 }, 430), tap(k, 4.75, () => k.find(/^Food/, { last: true }))]),
  },

  tidy: {
    length: 4,
    plan: {
      phase: 4,
      floors: [{ at: 0, color: LILAC }, { at: 0.001, color: CORAL, x: 560, y: 540 }],
      words: [{ at: 0.35, until: 3.75, x: 905, y: 350, size: 182, rows: ["Clears out", "the junk"] }],
      poses: [
        { X: 500, Y: 585, fx: 219, fy: 330, s: 1.55, rx: 4, ry: 27, rz: -2 },
        { at: 0.9, len: 1.05, Y: 540, fy: 500, s: 1.06, rx: 5, ry: 19, rz: -1 },
        { at: 2.1, len: 1.7, ry: 9, s: 1.1, ease: "out" },
      ],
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
      phase: 1,
      floors: [{ at: 0, color: CORAL }, { at: 0.001, color: "#000000", x: 1400, y: 400 }],
      words: [
        { at: 0.35, until: 2.95, x: 130, y: 370, size: 158, rows: ["Passwords", "stay covered"] },
        { at: 3, until: 5.75, x: 130, y: 370, size: 158, rows: ["Nothing leaves", "your phone"] },
      ],
      poses: [
        { X: 1440, Y: 560, fx: 219, fy: 240, s: 1.75, rx: 8, ry: -30, rz: 3 },
        { at: 0, len: 2.2, ry: -20, s: 1.6, ease: "out" },
        { at: 1.55, len: 1.2, X: 1450, Y: 540, fy: 480, s: 1.06, rx: 3, ry: -22, rz: 1 },
        { at: 3.5, len: 1.2, X: 1450, Y: 545, fy: 690, s: 1.42, rx: 7, ry: -18, rz: 1 },
        { at: 4.4, len: 1.6, s: 1.5, rx: 4, ry: -8, ease: "both" },
      ],
    },
    before: async (k) => {
      await k.press("Search your screenshots");
      await k.app.page().keyboard.type("wifi password");
      await k.skip(1200);
    },
    script: (k) => order([tap(k, 1.5, () => k.find(/, private/, { last: true })), tap(k, 3.5, () => k.find("Vault", { last: true }))]),
  },

  end: { page: "cards.html", length: 6, plan: { mode: "end" }, script: (k) => [[0.05, () => k.mark("end")]] },
};
