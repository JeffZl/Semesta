import { expect, it } from "vitest";

import { toCsv } from "./csv";

const line = (value: string | number | null) => toCsv([[value]]).slice(1, -2);

it("starts with the mark for UTF-8 and ends every row", () => {
  expect(
    toCsv([
      ["Nama", "Alpa"],
      ["Budi", 2],
    ]),
  ).toBe("\uFEFFNama,Alpa\r\nBudi,2\r\n");
});

it.each([
  ["plain", "plain"],
  ["a, b", '"a, b"'],
  ['say "hi"', '"say ""hi"""'],
  ["two\nlines", '"two\nlines"'],
  [null, ""],
  [-3.5, "-3.5"],
])("writes %j", (value, expected) => {
  expect(line(value)).toBe(expected);
});

it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\t=1"])("never lets %j run as a formula", (value) => {
  expect(line(value)).toBe(`'${value}`);
});

it("guards a formula that also needs quotes", () => {
  expect(line('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`);
});
