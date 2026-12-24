import { describe, expect, it } from "vitest";

import { placeSideBySide, visibleHours } from "./layout";

const block = (start: number, end: number) => ({ start: start * 60, end: end * 60 });

describe("visibleHours", () => {
  it("shows a school day, and stretches for early, late, and past-midnight sessions", () => {
    expect(visibleHours([])).toEqual({ from: 7, to: 18 });
    expect(visibleHours([block(5.5, 7), block(18, 19.2)])).toEqual({ from: 5, to: 20 });
    expect(visibleHours([block(23, 25)])).toEqual({ from: 7, to: 24 });
  });
});

describe("placeSideBySide", () => {
  const lanes = (blocks: ReturnType<typeof block>[]) =>
    placeSideBySide(blocks).map(({ lane, lanes: of }) => [lane, of]);

  it("gives separate and touching blocks the full width", () => {
    expect(lanes([block(8, 10), block(10, 12), block(13, 15)])).toEqual([
      [0, 1],
      [0, 1],
      [0, 1],
    ]);
  });

  it("splits overlapping blocks and reuses a free lane", () => {
    expect(lanes([block(8, 12), block(9, 10), block(10, 11), block(13, 14)])).toEqual([
      [0, 2],
      [1, 2],
      [1, 2],
      [0, 1],
    ]);
  });
});
