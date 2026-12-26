import { describe, expect, it } from "vitest";

import { previousGpa } from "./grades";
import { sksLimit } from "./krs";
import { statusRows } from "./status";

const attempt = (courseId: string, semesterStartsOn: string, points: number, sks = 3) => ({
  courseId,
  semesterStartsOn,
  points,
  sks,
});
const FIRST = "2024-08-26";
const SECOND = "2025-02-24";
const THIRD = "2025-08-25";
const FOURTH = "2026-02-23";
const attempts = [attempt("a", FIRST, 4), attempt("b", FIRST, 1), attempt("b", THIRD, 3), attempt("c", THIRD, 2)];

describe("status per semester", () => {
  const rows = statusRows(
    [
      { startsOn: THIRD, term: "ganjil", status: "active", sksTaken: 6 },
      { startsOn: FIRST, term: "ganjil", status: "active", sksTaken: 6 },
      { startsOn: SECOND, term: "genap", status: "on_leave", sksTaken: 0 },
      { startsOn: FOURTH, term: "genap", status: null, sksTaken: 0 },
    ],
    attempts,
  );

  it("starts with the oldest semester", () => {
    expect(rows.map(({ startsOn }) => startsOn)).toEqual([FIRST, SECOND, THIRD, FOURTH]);
  });

  it("has no IPS on leave, and keeps the IPK as it was", () => {
    expect(rows[0]).toMatchObject({ sksTaken: 6, sksPassed: 3, ips: 2.5, ipk: 2.5 });
    expect(rows[1]).toMatchObject({ sksTaken: 0, sksPassed: 0, ips: null, ipk: 2.5 });
  });

  it("counts a retaken course once in the IPK", () => {
    expect(rows[2]).toMatchObject({ sksPassed: 6, ips: 2.5, ipk: 3 });
  });

  it("shows an unfinished semester without an IPS", () => {
    expect(rows[3]).toMatchObject({ status: null, ips: null, ipk: 3 });
  });

  it("has no IPK before the first result", () => {
    expect(statusRows([{ startsOn: FIRST, term: "ganjil", status: "active", sksTaken: 20 }], [])[0]).toMatchObject({
      ips: null,
      ipk: null,
    });
  });

  it("gives a semester antara no number", () => {
    const withShort = statusRows(
      [
        { startsOn: FIRST, term: "ganjil", status: "active", sksTaken: 6 },
        { startsOn: SECOND, term: "genap", status: "active", sksTaken: 6 },
        { startsOn: "2025-06-30", term: "antara", status: "active", sksTaken: 3 },
        { startsOn: THIRD, term: "ganjil", status: "active", sksTaken: 6 },
      ],
      attempts,
    );
    expect(withShort.map(({ number }) => number)).toEqual([1, 2, null, 3]);
  });

  it("takes the next SKS limit from the last semester with results", () => {
    // The second semester was on leave, so the third one still looks at the first.
    expect(sksLimit(previousGpa(attempts, THIRD))).toBe(21);
  });
});
