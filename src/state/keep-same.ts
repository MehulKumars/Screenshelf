/**
 * Swaps in the old object wherever nothing about it changed. Reloading the library gives a new object for every
 * screenshot, and without this each reload would redraw every tile on screen instead of the one or two that changed.
 */
export function keepSame<T extends { id: number }>(before: readonly T[] | undefined, after: T[]): T[] {
  if (!before?.length) return after;
  const old = new Map(before.map((x) => [x.id, x]));
  return after.map((x) => {
    const y = old.get(x.id);
    return y && (Object.keys(x) as (keyof T)[]).every((k) => x[k] === y[k]) ? y : x;
  });
}
