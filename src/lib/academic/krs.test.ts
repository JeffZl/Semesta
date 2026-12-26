import { describe, expect, it } from "vitest";

import type { Attempt } from "./grades";
import {
  compareStanding,
  courseStanding,
  krsProblems,
  meetingsClash,
  SHORT_SEMESTER_SKS,
  sksLimit,
  type KrsClass,
} from "./krs";

const klass = (id: string, change: Partial<KrsClass> = {}): KrsClass => ({
  id,
  courseId: `course-${id}`,
  sks: 3,
  isRequired: true,
  kind: "regular",
  requires: [],
  meetings: [],
  capacity: 30,
  taken: 0,
  ...change,
});
const attempt = (courseId: string, points: number, sks = 3): Attempt => ({
  courseId,
  points,
  sks,
  semesterStartsOn: "2025-08-04",
});
const codes = (candidate: KrsClass, chosen: KrsClass[] = [], attempts: Attempt[] = [], limit = 24) =>
  krsProblems(candidate, { chosen, attempts, limit }).map(({ code }) => code);

describe("sksLimit", () => {
  it.each([
    [4, 24],
    [3, 24],
    [2.99, 21],
    [2.5, 21],
    [2.49, 18],
    [2, 18],
    [1.99, 15],
    [1.5, 15],
    [1.49, 12],
    [0, 12],
    [null, 20],
  ])("previous IPS %s allows %i SKS", (ips, limit) => {
    expect(sksLimit(ips)).toBe(limit);
  });
});

describe("retakes", () => {
  it.each([
    [undefined, true, "new"],
    [0, true, "must_retake"],
    [1, true, "must_retake"],
    [1, false, "can_retake"],
    [2, true, "can_improve"],
    [2.3, true, "can_improve"],
    [2.7, true, "passed"],
  ])("best points %s, required %s: %s", (points, isRequired, standing) => {
    const attempts = points === undefined ? [] : [attempt("course-a", points)];
    expect(courseStanding(klass("a", { isRequired }), attempts)).toBe(standing);
  });

  it("looks at the best attempt, and lists failed courses first", () => {
    expect(courseStanding(klass("a"), [attempt("course-a", 1), attempt("course-a", 3)])).toBe("passed");
    expect((["passed", "new", "can_improve", "must_retake"] as const).toSorted(compareStanding)).toEqual([
      "must_retake",
      "new",
      "can_improve",
      "passed",
    ]);
  });

  it("blocks B- and better, but not C+", () => {
    expect(codes(klass("a"), [], [attempt("course-a", 2.7)])).toEqual(["already_passed"]);
    expect(codes(klass("a"), [], [attempt("course-a", 2.3)])).toEqual([]);
  });
});

describe("krsProblems", () => {
  it("names each prerequisite that is missing or failed", () => {
    const candidate = klass("a", { requires: ["x", "y", "z"] });
    const attempts = [attempt("x", 2), attempt("y", 1)];
    expect(krsProblems(candidate, { chosen: [], attempts, limit: 24 })).toEqual([
      { code: "prerequisite_missing", courseIds: ["y", "z"] },
    ]);
  });

  it("finds clashes on the same day only, and lets classes touch", () => {
    const at = (weekday: number, startTime: string, endTime: string) => [{ weekday, startTime, endTime }];
    expect(meetingsClash(at(1, "07:30", "10:00"), at(1, "09:59", "12:00"))).toBe(true);
    expect(meetingsClash(at(1, "07:30", "10:00"), at(1, "10:00", "12:00"))).toBe(false);
    expect(meetingsClash(at(1, "07:30", "10:00"), at(2, "07:30", "10:00"))).toBe(false);

    const chosen = klass("b", { meetings: at(1, "09:00", "11:00") });
    expect(
      krsProblems(klass("a", { meetings: at(1, "07:30", "10:00") }), { chosen: [chosen], attempts: [], limit: 24 }),
    ).toEqual([{ code: "clash", classId: "b" }]);
  });

  it("allows one class per course", () => {
    expect(codes(klass("a2", { courseId: "course-a" }), [klass("a")])).toEqual(["same_course"]);
  });

  it("stops at the last seat and at the SKS limit", () => {
    expect(codes(klass("a", { capacity: 10, taken: 9 }))).toEqual([]);
    expect(codes(klass("a", { capacity: 10, taken: 10 }))).toEqual(["class_full"]);
    const chosen = [klass("b", { sks: 4 }), klass("c", { sks: 3 })];
    expect(codes(klass("a", { sks: 3 }), chosen, [], 10)).toEqual([]);
    expect(krsProblems(klass("a", { sks: 4 }), { chosen, attempts: [], limit: 10 })).toEqual([
      { code: "over_limit", total: 11, limit: 10 },
    ]);
  });

  it("only allows retakes of regular courses in a semester antara", () => {
    const attempts = [attempt("course-failed", 1), attempt("course-weak", 2), attempt("course-good", 3)];
    const inShort = (id: string, change: Partial<KrsClass> = {}) =>
      krsProblems(klass(id, change), { chosen: [], attempts, limit: SHORT_SEMESTER_SKS, isShort: true }).map(
        ({ code }) => code,
      );
    expect(["failed", "weak", "good", "new"].map((id) => inShort(id))).toEqual([
      [],
      [],
      ["already_passed"],
      ["retake_only"],
    ]);
    expect(inShort("failed", { kind: "thesis" })).toContain("retake_only");
    expect(inShort("failed", { sks: 9 })).toEqual([]);
    expect(inShort("failed", { sks: 10 })).toEqual(["over_limit"]);
  });

  it("does not compare a chosen class with itself", () => {
    const chosen = klass("a", { meetings: [{ weekday: 1, startTime: "07:30", endTime: "10:00" }] });
    expect(codes(chosen, [chosen], [], 3)).toEqual([]);
  });

  it("asks for 120 SKS and an IPK of 2.00 before the thesis", () => {
    const thesis = klass("t", { kind: "thesis", sks: 6 });
    const record = (count: number, points: number) => Array.from({ length: count }, (_, i) => attempt(`c${i}`, points));
    expect(codes(thesis, [], record(39, 3))).toEqual(["thesis_requirements"]);
    expect(codes(thesis, [], record(40, 3))).toEqual([]);
    expect(codes(thesis, [], [...record(40, 2), attempt("bad", 0)])).toEqual(["thesis_requirements"]);
  });

  it.each([
    ["internship", 80],
    ["community", 100],
  ] as const)("asks for enough SKS before the %s, whatever the IPK is", (kind, need) => {
    const candidate = klass("i", { kind });
    const record = (sks: number) => [attempt("a", 2, sks), attempt("failed", 1, 20)];
    expect(krsProblems(candidate, { chosen: [], attempts: record(need - 1), limit: 24 })).toEqual([
      { code: "internship_requirements", need },
    ]);
    expect(codes(candidate, [], record(need))).toEqual([]);
  });
});
