import { describe, expect, it } from "vitest";

import { attentionReasons, hasEnoughSessions, percent, type StudentFacts } from "./analytics";

const fine: StudentFacts = { absences: 0, missing: 0, averageScore: 80, scoreCount: 3 };
const codes = (facts: Partial<StudentFacts>) => attentionReasons({ ...fine, ...facts }).map(({ code }) => code);

describe("who needs attention", () => {
  it("leaves everyone else alone", () => {
    expect(codes({})).toEqual([]);
    expect(codes({ averageScore: null, scoreCount: 0 })).toEqual([]);
  });

  it.each([
    [1, []],
    [2, ["absences"]],
    [4, ["absences"]],
  ])("%d absences", (absences, expected) => {
    expect(codes({ absences })).toEqual(expected);
  });

  it.each([
    [1, []],
    [2, ["missing"]],
  ])("%d missing assignments", (missing, expected) => {
    expect(codes({ missing })).toEqual(expected);
  });

  it.each([
    [54.99, 2, ["low_score"]],
    [55, 2, []],
    [20, 1, []],
  ])("an average of %d after %d scores", (averageScore, scoreCount, expected) => {
    expect(codes({ averageScore, scoreCount })).toEqual(expected);
  });

  it("gives every reason with its numbers", () => {
    expect(attentionReasons({ absences: 3, missing: 2, averageScore: 41.5, scoreCount: 2 })).toEqual([
      { code: "absences", count: 3, limit: 3 },
      { code: "missing", count: 2 },
      { code: "low_score", average: 41.5 },
    ]);
  });
});

it("needs two sessions before it draws a chart", () => {
  expect([0, 1, 2].map(hasEnoughSessions)).toEqual([false, false, true]);
});

it("knows no share of nothing", () => {
  expect(percent(0, 0)).toBeNull();
  expect(percent(2, 3)).toBe(67);
});
