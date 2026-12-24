import { expect, it } from "vitest";
import { keepSame } from "@/state/keep-same";

it("reuses what did not change, and only that", () => {
  const before = [{ id: 1, title: "a" }, { id: 2, title: "b" }, { id: 3, title: "c" }];
  const after = keepSame(before, [{ id: 4, title: "new" }, { id: 1, title: "a" }, { id: 2, title: "changed" }]);
  expect(after[1]).toBe(before[0]);
  expect(after).toEqual([{ id: 4, title: "new" }, { id: 1, title: "a" }, { id: 2, title: "changed" }]);
});
