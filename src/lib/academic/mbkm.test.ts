import { describe, expect, it } from "vitest";

import { isMbkmOpen, isMbkmRunning, MBKM_STATUSES, mbkmCourses } from "./mbkm";

const course = (id: string, requires: string[] = [], kind = "regular") => ({ id, kind, requires });
const result = (courseId: string, points: number) => ({ courseId, points, sks: 3, semesterStartsOn: "2026-02-02" });

describe("the courses an MBKM can replace", () => {
  const courses = [
    course("new"),
    course("failed"),
    course("weak"),
    course("good"),
    course("after-good", ["good"]),
    course("after-failed", ["failed"]),
    course("thesis", [], "thesis"),
    course("kkn", [], "community"),
  ];
  const attempts = [result("failed", 1), result("weak", 2.3), result("good", 2.7)];

  it("are the regular ones that a KRS would allow too", () => {
    expect(mbkmCourses(courses, attempts).map(({ id }) => id)).toEqual(["new", "failed", "weak", "after-good"]);
  });

  it("look at the best attempt", () => {
    expect(
      mbkmCourses([course("failed"), course("after-failed", ["failed"])], [...attempts, result("failed", 3)]),
    ).toEqual([course("after-failed", ["failed"])]);
  });
});

it("is open until it is decided, and counts from the approval on", () => {
  expect(MBKM_STATUSES.filter(isMbkmOpen)).toEqual(["advisor", "admin"]);
  expect(MBKM_STATUSES.filter(isMbkmRunning)).toEqual(["active", "finished"]);
});
