import { describe, expect, it } from "vitest";

import {
  academicYearLabel,
  academicYearOfStart,
  semesterStartFor,
  sessionDate,
  studentSemester,
  termOfStart,
  weekNumber,
} from "./semester";

describe("term and academic year", () => {
  it.each([
    ["2026-07-01", "ganjil", 2026],
    ["2026-12-28", "ganjil", 2026],
    ["2027-01-04", "genap", 2026],
    ["2027-06-28", "genap", 2026],
  ])("a semester starting %s is %s of %i", (start, term, year) => {
    expect(termOfStart(start)).toBe(term);
    expect(academicYearOfStart(start)).toBe(year);
  });

  it("labels the academic year", () => {
    expect(academicYearLabel(2026)).toBe("2026/2027");
  });
});

describe("studentSemester", () => {
  it.each([
    [2024, 2026, "ganjil", 5],
    [2025, 2026, "genap", 4],
    [2023, 2026, "genap", 8],
    [2026, 2026, "ganjil", 1],
  ] as const)("entered %i, in %i %s: semester %i", (entry, year, term, expected) => {
    expect(studentSemester(entry, year, term)).toBe(expected);
  });
});

describe("weeks", () => {
  it("counts from the Monday of week 1, and below 1 before it", () => {
    expect(weekNumber("2026-11-16", "2026-11-16")).toBe(1);
    expect(weekNumber("2026-11-16", "2026-11-22")).toBe(1);
    expect(weekNumber("2026-11-16", "2026-11-23")).toBe(2);
    expect(weekNumber("2026-11-16", "2026-11-15")).toBe(0);
  });

  it.each([0, 1, 6, 8, 16])("puts any day of the week in week %i", (week) => {
    for (const today of ["2026-12-21", "2026-12-24", "2026-12-27", "2027-01-01"]) {
      expect(weekNumber(semesterStartFor(today, week), today)).toBe(week);
    }
  });

  it("spaces sessions one week apart, across a new year", () => {
    expect(sessionDate("2026-11-16", 4, 6)).toBe("2026-12-24");
    expect(sessionDate("2026-11-16", 4, 8)).toBe("2027-01-07");
  });
});
