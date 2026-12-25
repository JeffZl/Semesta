import { describe, expect, it } from "vitest";

import { parsePoints, rubricProblem, rubricScore, sumPoints } from "./rubric";

describe("parsePoints", () => {
  it.each([
    ["0", 40, 0],
    ["40", 40, 40],
    ["27,5", 40, 27.5],
    [" 27.25 ", 40, 27.25],
    ["41", 40, null],
    ["40,01", 40, null],
    ["-1", 40, null],
    ["", 40, null],
    ["1e1", 40, null],
  ])("reads %j with a limit of %s as %s", (text, limit, expected) => {
    expect(parsePoints(text, limit)).toBe(expected);
  });
});

describe("rubricScore", () => {
  const criteria = [
    { id: "a", points: 60 },
    { id: "b", points: 40 },
  ];

  it("adds up the points without rounding errors", () => {
    expect(rubricScore(criteria, { a: "50,1", b: "30,2" })).toEqual({ score: 80.3, isComplete: true });
    expect(sumPoints([0.1, 0.2])).toBe(0.3);
  });

  it("is not complete until every criterion has valid points", () => {
    expect(rubricScore(criteria, { a: "50" })).toEqual({ score: 50, isComplete: false });
    expect(rubricScore(criteria, { a: "50", b: "41" })).toEqual({ score: 50, isComplete: false });
  });
});

describe("rubricProblem", () => {
  const of = (...points: number[]) => points.map((value, index) => ({ title: `Kriteria ${index}`, points: value }));

  it("wants 2 to 8 criteria with 100 points in total", () => {
    expect(rubricProblem(of(60, 40))).toBeNull();
    expect(rubricProblem(of(100))).toBe("rubric_count");
    expect(rubricProblem(of(20, 10, 10, 10, 10, 10, 10, 10, 10))).toBe("rubric_count");
    expect(rubricProblem(of(60, 39))).toBe("rubric_total");
    expect(rubricProblem(of(100, 0))).toBe("rubric_total");
    expect(rubricProblem(of(60.5, 39.5))).toBe("rubric_total");
  });

  it("wants a name for every criterion", () => {
    expect(
      rubricProblem([
        { title: " ", points: 50 },
        { title: "Isi", points: 50 },
      ]),
    ).toBe("criterion_required");
  });
});
