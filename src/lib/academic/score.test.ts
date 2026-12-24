import { expect, it } from "vitest";

import { parseScore } from "./score";

it.each([
  ["87,5", 87.5],
  [" 100 ", 100],
  ["0", 0],
  ["84.99", 84.99],
  ["", null],
  ["  ", null],
  ["100.01", undefined],
  ["-1", undefined],
  ["1e2", undefined],
  ["80.123", undefined],
  ["A", undefined],
])("reads %j as %s", (text, expected) => {
  expect(parseScore(text)).toBe(expected);
});
