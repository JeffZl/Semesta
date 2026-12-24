import { describe, expect, it } from "vitest";

import {
  canImprove,
  cumulativeGpa,
  gradeFor,
  isPassed,
  passedSks,
  previousGpa,
  semesterGpa,
  type Attempt,
} from "./grades";

const attempt = (courseId: string, points: number, semesterStartsOn = "2025-08-04", sks = 3): Attempt => ({
  courseId,
  points,
  semesterStartsOn,
  sks,
});

describe("gradeFor", () => {
  it.each([
    [100, "A", 4],
    [85, "A", 4],
    [84.99, "A-", 3.7],
    [80, "A-", 3.7],
    [75, "B+", 3.3],
    [70, "B", 3],
    [65, "B-", 2.7],
    [60, "C+", 2.3],
    [55, "C", 2],
    [54.99, "D", 1],
    [40, "D", 1],
    [39.99, "E", 0],
    [0, "E", 0],
  ])("%d is %s", (score, letter, points) => {
    expect(gradeFor(score)).toMatchObject({ letter, points });
  });

  it("refuses scores outside 0 to 100", () => {
    expect(() => gradeFor(-1)).toThrow(RangeError);
    expect(() => gradeFor(100.1)).toThrow(RangeError);
    expect(() => gradeFor(Number.NaN)).toThrow(RangeError);
  });
});

describe("passing and improving", () => {
  it.each([
    [0, false, false],
    [1, false, false],
    [2, true, true],
    [2.3, true, true],
    [2.7, true, false],
    [4, true, false],
  ])("%d points: passed %s, can improve %s", (points, passed, improve) => {
    expect(isPassed(points)).toBe(passed);
    expect(canImprove(points)).toBe(improve);
  });
});

describe("IPS and IPK", () => {
  const failed = attempt("os", 1, "2025-08-04");
  const retaken = attempt("os", 3, "2026-08-03");
  const other = attempt("web", 4, "2025-08-04", 4);

  it("weighs by SKS, and counts a failed course in that semester", () => {
    expect(semesterGpa([failed, other], "2025-08-04")).toBe(2.71);
  });

  it("counts a retaken course once in the IPK, with the best grade", () => {
    expect(cumulativeGpa([failed, other, retaken])).toBe(3.57);
    expect(cumulativeGpa([retaken, attempt("os", 2, "2027-01-04")])).toBe(3);
    expect(passedSks([failed, other])).toBe(4);
    expect(passedSks([failed, other, retaken])).toBe(7);
  });

  it("is empty without grades", () => {
    expect(semesterGpa([], "2025-08-04")).toBeNull();
    expect(cumulativeGpa([])).toBeNull();
    expect(previousGpa([], "2026-08-03")).toBeNull();
  });

  it("uses the last semester with grades before this one", () => {
    const attempts = [failed, other, attempt("ai", 2, "2024-08-05")];
    expect(previousGpa(attempts, "2026-08-03")).toBe(2.71);
    expect(previousGpa([...attempts, retaken], "2026-08-03")).toBe(2.71);
  });

  it("does not lose a limit to rounding", () => {
    const attempts = [3.3, 3.3, 2.7, 2.7].map((points, index) => attempt(`c${index}`, points));
    expect(semesterGpa(attempts, "2025-08-04")).toBe(3);
  });
});
