import { describe, expect, it } from "vitest";

import {
  assignmentAverage,
  blockedCourses,
  canImprove,
  cumulativeGpa,
  DEFAULT_WEIGHTS,
  finalScore,
  gradeFor,
  isLowGpa,
  isPassed,
  passedSks,
  previousGpa,
  repeatedCourses,
  semesterGpa,
  semesterSummaries,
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
    // A good retake in a semester antara changes the IPK, not the limit.
    const short = { courseId: "a", sks: 3, points: 4, semesterStartsOn: "2026-06-22", isShort: true };
    expect(previousGpa([...attempts, short], "2026-08-03")).toBe(2.71);
    expect(previousGpa([short], "2026-08-03")).toBeNull();
  });

  it("does not lose a limit to rounding", () => {
    const attempts = [3.3, 3.3, 2.7, 2.7].map((points, index) => attempt(`c${index}`, points));
    expect(semesterGpa(attempts, "2025-08-04")).toBe(3);
  });
});

describe("final score", () => {
  it("weighs the three parts", () => {
    expect(finalScore({ assignment: 80, uts: 70, uas: 90 }, DEFAULT_WEIGHTS)).toBe(81);
    expect(finalScore({ assignment: 80, uts: 70, uas: 90 }, { assignment: 0, uts: 0, uas: 100 })).toBe(90);
  });

  it("rounds to two decimals, halves up", () => {
    expect(finalScore({ assignment: 84.99, uts: 84.99, uas: 85.01 }, DEFAULT_WEIGHTS)).toBe(85);
    expect(finalScore({ assignment: 0.05, uts: 0, uas: 0 }, { assignment: 10, uts: 50, uas: 40 })).toBe(0.01);
  });

  it("counts a UAS that was not allowed as 0, and still counts the rest", () => {
    expect(finalScore({ assignment: 90, uts: 80, uas: 0 }, DEFAULT_WEIGHTS)).toBe(51);
  });

  it("is unknown while a part is missing", () => {
    expect(finalScore({ assignment: 80, uts: null, uas: 90 }, DEFAULT_WEIGHTS)).toBeNull();
  });
});

describe("average of the assignments", () => {
  it("counts missing work as 0", () => {
    expect(assignmentAverage([80, 70], 3)).toBe(50);
    expect(assignmentAverage([], 2)).toBe(0);
  });
  it("is unknown before the first deadline", () => {
    expect(assignmentAverage([], 0)).toBeNull();
  });
});

describe("semester summaries", () => {
  it("skips semesters without grades, and lets the IPK follow a retake", () => {
    const attempts = [
      attempt("os", 1, "2024-08-05"),
      attempt("web", 3, "2024-08-05"),
      // Nothing in 2025: a semester on leave.
      attempt("os", 4, "2026-01-05"),
    ];
    expect(semesterSummaries(attempts)).toEqual([
      { startsOn: "2024-08-05", sks: 6, passedSks: 3, gpa: 2, cumulativeGpa: 2 },
      { startsOn: "2026-01-05", sks: 3, passedSks: 3, gpa: 4, cumulativeGpa: 3.5 },
    ]);
    expect(semesterSummaries([])).toEqual([]);
  });

  it("keeps the better grade when a retake goes worse", () => {
    const [, second] = semesterSummaries([attempt("os", 2.3, "2024-08-05"), attempt("os", 1, "2025-01-06")]);
    expect(second).toMatchObject({ gpa: 1, cumulativeGpa: 2.3 });
  });

  it.each([
    [null, false],
    [2, false],
    [1.99, true],
    [0, true],
  ])("an IPS of %s is low: %s", (gpa, isLow) => {
    expect(isLowGpa(gpa)).toBe(isLow);
  });
});

describe("attempts and blocked courses", () => {
  it("lists only courses taken again, oldest attempt first", () => {
    const later = attempt("os", 3, "2026-01-05");
    const first = attempt("os", 1, "2025-08-04");
    expect(repeatedCourses([later, attempt("web", 4), first])).toEqual([[first, later]]);
  });

  const rules = [
    { courseId: "network", requiredCourseId: "os" },
    { courseId: "security", requiredCourseId: "network" },
    { courseId: "mobile", requiredCourseId: "web" },
  ];
  it("follows the chain of a failed course", () => {
    expect(blockedCourses([attempt("os", 1), attempt("web", 3)], rules)).toEqual([
      { courseId: "os", blocks: ["network", "security"] },
    ]);
  });
  it("is empty once the course is passed", () => {
    expect(blockedCourses([attempt("os", 1), attempt("os", 2, "2026-01-05")], rules)).toEqual([]);
  });
  it("survives rules that point at each other", () => {
    const loop = [...rules, { courseId: "os", requiredCourseId: "security" }];
    expect(blockedCourses([attempt("os", 0)], loop)[0]!.blocks).toEqual(["network", "security"]);
  });
});
