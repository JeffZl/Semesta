import { describe, expect, it } from "vitest";

import { overlappingGroups } from "./clusters";

const block = (name: string, start: number, end: number) => ({ name, start, end });
const shape = (blocks: ReturnType<typeof block>[]) =>
  overlappingGroups(blocks).map(({ start, end, items }) => [start, end, items.map(({ name }) => name).join("")]);

describe("overlappingGroups", () => {
  it("keeps blocks apart that only touch", () => {
    expect(shape([block("b", 60, 120), block("a", 0, 60)])).toEqual([
      [0, 60, "a"],
      [60, 120, "b"],
    ]);
  });

  it("joins a chain of overlaps, and one block inside another", () => {
    expect(shape([block("a", 0, 60), block("b", 50, 100), block("c", 90, 95), block("d", 100, 110)])).toEqual([
      [0, 100, "abc"],
      [100, 110, "d"],
    ]);
  });

  it("is empty without blocks", () => {
    expect(shape([])).toEqual([]);
  });
});
