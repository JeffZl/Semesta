import { describe, expect, it } from "vitest";

import type { Attempt, Letter } from "./grades";
import type { KrsProblem } from "./krs";
import { canWait } from "./krs";
import {
  currentPlan,
  isOfferedIn,
  plannableCourses,
  projectPlan,
  termOfSemester,
  type PlanCourse,
  type PlanEntry,
  type PlanFacts,
} from "./planner";

const course = (id: string, recommendedSemester: number, more: Partial<PlanCourse> = {}): PlanCourse => ({
  id,
  recommendedSemester,
  sks: 3,
  isRequired: true,
  kind: "regular",
  requires: [],
  ...more,
});
const past = (courseId: string, points: number, sks = 3): Attempt => ({
  courseId,
  sks,
  points,
  semesterStartsOn: "2026-02-02",
});
const entry = (courseId: string, semester: number, expected: Letter | null = null): PlanEntry => ({
  courseId,
  semester,
  expected,
});
const facts = (more: Partial<PlanFacts>): PlanFacts => ({
  courses: [],
  attempts: [],
  current: { semester: 5, courseIds: [] },
  from: 6,
  ...more,
});
const project = (saved: PlanEntry[], more: Partial<PlanFacts>) =>
  projectPlan(currentPlan(saved, facts(more)), facts(more));
const problems = (saved: PlanEntry[], more: Partial<PlanFacts>, courseId: string) =>
  project(saved, more)
    .semesters.flatMap(({ courses }) => courses)
    .find(({ course: { id } }) => id === courseId)!.problems;

describe("terms", () => {
  it("starts in ganjil and alternates", () => {
    expect([1, 2, 7, 8].map(termOfSemester)).toEqual(["ganjil", "genap", "ganjil", "genap"]);
  });

  it("offers a regular course once a year, and a thesis or an internship always", () => {
    expect(isOfferedIn(course("a", 4), 6)).toBe(true);
    expect(isOfferedIn(course("a", 4), 7)).toBe(false);
    for (const kind of ["thesis", "internship", "community"] as const) {
      expect(isOfferedIn(course("a", 4, { kind }), 7)).toBe(true);
    }
  });
});

describe("currentPlan", () => {
  const courses = [course("now", 5), course("later", 6), course("good", 4), course("weak", 4)];
  const attempts = [past("good", 3), past("weak", 2)];
  const current = { semester: 5, courseIds: ["now"] };

  it("always holds the courses taken now, with the grade that was expected for them", () => {
    expect(currentPlan([], facts({ courses, current }))).toEqual([entry("now", 5)]);
    expect(currentPlan([entry("now", 5, "B")], facts({ courses, current }))).toEqual([entry("now", 5, "B")]);
    // Planned for later, but taken already.
    expect(currentPlan([entry("now", 7, "A")], facts({ courses, current }))).toEqual([entry("now", 5)]);
  });

  it("drops what is over, passed, or unknown, and keeps a C that can be improved", () => {
    const saved = [entry("later", 4), entry("good", 6), entry("gone", 6), entry("weak", 6, "A")];
    expect(currentPlan(saved, facts({ courses, attempts }))).toEqual([entry("weak", 6, "A")]);
    expect(currentPlan([entry("later", 15)], facts({ courses }))).toEqual([]);
  });
});

describe("projectPlan", () => {
  it("shows every semester up to the eighth, and more when they are needed", () => {
    const numbers = (saved: PlanEntry[], more: Partial<PlanFacts>) =>
      project(saved, { courses: [course("a", 6)], ...more }).semesters.map(({ semester }) => semester);
    expect(numbers([], {})).toEqual([6, 7, 8]);
    expect(numbers([entry("a", 10)], {})).toEqual([6, 7, 8, 9, 10]);
    expect(numbers([], { from: 15, current: { semester: 14, courseIds: ["a"] } })).toEqual([14]);
    expect(numbers([], { from: 10, current: { semester: 9, courseIds: ["a"] } })).toEqual([9, 10]);
  });

  it("warns about a course that is not offered in that term", () => {
    const courses = [course("a", 6)];
    expect(problems([entry("a", 7)], { courses }, "a")).toEqual([{ code: "not_offered" }]);
    expect(problems([entry("a", 6)], { courses }, "a")).toEqual([]);
  });

  it("wants a prerequisite in an earlier semester, not in the same one", () => {
    const courses = [course("a", 6), course("b", 6, { requires: ["a"] })];
    const missing = [{ code: "prerequisite_missing", courseIds: ["a"] }];
    expect(problems([entry("b", 6)], { courses }, "b")).toEqual(missing);
    expect(problems([entry("a", 6), entry("b", 6)], { courses }, "b")).toEqual(missing);
    expect(problems([entry("a", 6), entry("b", 8)], { courses }, "b")).toEqual([]);
    expect(problems([entry("a", 6, "C"), entry("b", 8)], { courses }, "b")).toEqual([]);
    // An expected D would block it, like a real one.
    expect(problems([entry("a", 6, "D"), entry("b", 8)], { courses }, "b")).toEqual(missing);
    expect(problems([entry("b", 6)], { courses, attempts: [past("a", 1)] }, "b")).toEqual(missing);
    expect(problems([entry("b", 6)], { courses, attempts: [past("a", 2)] }, "b")).toEqual([]);
  });

  it("counts a course that is taken now as passed for the next semester", () => {
    const courses = [course("a", 5), course("b", 6, { requires: ["a"] })];
    const current = { semester: 5, courseIds: ["a"] };
    expect(problems([entry("b", 6)], { courses, current }, "b")).toEqual([]);
    expect(problems([entry("a", 5, "E"), entry("b", 6)], { courses, current }, "b")).toHaveLength(1);
  });

  it("knows the requirements of a thesis and an internship", () => {
    const courses = [
      course("big", 6, { sks: 20 }),
      course("thesis", 8, { kind: "thesis", sks: 6 }),
      course("work", 6, { kind: "internship" }),
    ];
    const attempts = [past("old", 3, 100)];
    expect(problems([entry("thesis", 8)], { courses, attempts }, "thesis")).toEqual([{ code: "thesis_requirements" }]);
    expect(problems([entry("big", 6), entry("thesis", 8)], { courses, attempts }, "thesis")).toEqual([]);
    expect(problems([entry("work", 6)], { courses, attempts }, "work")).toEqual([]);
    expect(problems([entry("work", 6)], { courses, attempts: [past("old", 3, 79)] }, "work")).toEqual([
      { code: "internship_requirements", need: 80 },
    ]);
  });

  it("takes the limit from the last results, and from expected grades once a semester is complete", () => {
    const courses = [course("a", 6), course("b", 6)];
    const limits = (saved: PlanEntry[]) =>
      project(saved, { courses, attempts: [past("old", 2.7)] }).semesters.map(({ limit }) => limit);
    expect(limits([])).toEqual([21, 21, 21]);
    expect(limits([entry("a", 6, "A"), entry("b", 6)])).toEqual([21, 21, 21]);
    expect(limits([entry("a", 6, "A"), entry("b", 6, "B")])).toEqual([21, 24, 24]);
    expect(limits([entry("a", 6, "D"), entry("b", 6, "D")])).toEqual([21, 12, 12]);
  });

  it("shows the IPS and IPK that the expected grades would give", () => {
    const courses = [course("a", 6), course("b", 6), course("weak", 4)];
    const attempts = [past("weak", 2), past("old", 3)];
    const [first] = project([entry("a", 6, "A"), entry("b", 6), entry("weak", 6, "B")], {
      courses,
      attempts,
    }).semesters;
    expect(first).toMatchObject({ sks: 9, filled: 2, gpa: 3.5 });
    // The better attempt replaces the C: (3 + 4 + 3) / 3.
    expect(first!.cumulativeGpa).toBe(3.33);
    const empty = project([entry("a", 6)], { courses, attempts });
    expect(empty.semesters[0]).toMatchObject({ gpa: null, cumulativeGpa: null, filled: 0 });
    expect(empty.cumulativeGpa).toBe(2.5);
  });

  it("shows a semester antara without letting it change the next limit", () => {
    const courses = [course("weak", 3), course("a", 5)];
    const attempts = [past("weak", 2)];
    const current = { semester: 4, courseIds: ["weak"], isShort: true };
    const plan = [entry("weak", 4, "A"), entry("a", 5)];
    const [now, next] = project(plan, { courses, attempts, current, from: 5 }).semesters;
    expect(now).toMatchObject({ term: "antara", isCurrent: true, gpa: 4, cumulativeGpa: 4 });
    expect(next).toMatchObject({ semester: 5, term: "ganjil", limit: 18 });
    const regular = project(plan, { courses, attempts, current: { ...current, isShort: false }, from: 5 });
    expect(regular.semesters[1]).toMatchObject({ limit: 24 });
  });

  it("adds up the SKS once and names the required courses that are left", () => {
    const courses = [course("a", 6), course("b", 6), course("weak", 4), course("free", 6, { isRequired: false })];
    const attempts = [past("weak", 2)];
    const result = project([entry("a", 6, "E"), entry("weak", 6)], { courses, attempts });
    expect(result.sks).toBe(3);
    expect(result.missing).toEqual(["a", "b"]);
  });
});

describe("plannableCourses", () => {
  it("puts failed courses first and leaves out what is passed or planned", () => {
    const courses = [course("new", 5), course("weak", 1), course("failed", 7), course("good", 1), course("planned", 6)];
    const attempts = [past("weak", 2.3), past("failed", 1), past("good", 4)];
    const found = plannableCourses([entry("planned", 6)], { courses, attempts });
    expect(found.map(({ id }) => id)).toEqual(["failed", "new", "weak"]);
  });
});

describe("canWait", () => {
  it("is only for someone who misses nothing but a seat", () => {
    const full: KrsProblem = { code: "class_full" };
    expect(canWait([full])).toBe(true);
    expect(canWait([])).toBe(false);
    expect(canWait([full, { code: "clash", classId: "x" }])).toBe(false);
    expect(canWait([{ code: "clash", classId: "x" }])).toBe(false);
  });
});
