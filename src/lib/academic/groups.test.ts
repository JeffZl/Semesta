import { describe, expect, it } from "vitest";

import { canChooseGroup, splitGroupScores } from "./groups";

const CLOSES = "2026-03-10T16:59:59Z";
const rules = { mode: "students", min: 2, max: 4, closesAt: CLOSES } as const;

describe("canChooseGroup", () => {
  it("ends at the forming deadline", () => {
    expect(canChooseGroup(rules, new Date("2026-03-10T16:59:58Z"))).toBe(true);
    expect(canChooseGroup(rules, new Date(CLOSES))).toBe(false);
  });

  it("is never possible when the lecturer arranges the groups", () => {
    expect(canChooseGroup({ ...rules, mode: "lecturer", closesAt: null }, new Date("2026-03-01T00:00:00Z"))).toBe(
      false,
    );
  });
});

describe("splitGroupScores", () => {
  const members = (...scores: (number | null)[]) => scores.map((score, index) => ({ studentId: `s${index}`, score }));

  it("finds the score of the group and who has another one", () => {
    const { score, exceptions } = splitGroupScores(members(70, 85, 85, 90));
    expect(score).toBe(85);
    expect([...exceptions]).toEqual([
      ["s0", 70],
      ["s3", 90],
    ]);
  });

  it("has no exceptions when everyone has the same score", () => {
    expect(splitGroupScores(members(80, 80)).exceptions.size).toBe(0);
  });

  it("uses the score of a rubric when it is known, even when nobody has it", () => {
    const { score, exceptions } = splitGroupScores(members(70, 70), 80);
    expect(score).toBe(80);
    expect(exceptions.size).toBe(2);
  });

  it("leaves out members without a score", () => {
    expect(splitGroupScores(members(null, 75))).toEqual({ score: 75, exceptions: new Map() });
    expect(splitGroupScores(members(null, null)).score).toBeNull();
  });
});
