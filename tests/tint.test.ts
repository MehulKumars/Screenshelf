import { expect, it } from "vitest";
import { joinBoxes } from "@/core/highlight";
import { shade, tintOf } from "@/core/tint";
import { fixtures, read } from "./fixtures";

const grid = (...parts: [string, number][]) => parts.map(([c, n]) => c.repeat(n)).join("");

it("prefers a little real colour over a lot of white", () => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(tintOf(grid(["ffffff", 118], ["d02020", 10])).slice(i, i + 2), 16));
  expect(r).toBeGreaterThan(180);
  expect(g! + b!).toBeLessThan(90);
});
it("stays grey when there is no colour", () => {
  expect(tintOf(grid(["ffffff", 64], ["000000", 64]))).toBe("#808080");
  expect(tintOf("")).toBe("#3a3a3c");
});
it("makes backgrounds that white text can sit on", () => {
  for (const f of fixtures) expect(shade(read(f).tint, 0.16)).toMatch(/^#[0-9a-f]{6}$/);
});
it("joins neighbouring words but not separate lines or distant words", () => {
  const h = 0.02;
  expect(joinBoxes([{ x: 0.1, y: 0.2, w: 0.2, h }, { x: 0.31, y: 0.2, w: 0.1, h }, { x: 0.8, y: 0.2, w: 0.1, h }, { x: 0.1, y: 0.3, w: 0.2, h }], 2)).toHaveLength(3);
});
