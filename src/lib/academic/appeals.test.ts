import { describe, expect, it } from "vitest";

import { appealClosesAt, correctedGrade, isAppealOpen } from "./appeals";
import { DEFAULT_WEIGHTS } from "./grades";

const PUBLISHED = "2026-12-28T03:00:00Z";

describe("isAppealOpen", () => {
  it("lasts seven days, also across a new year", () => {
    expect(appealClosesAt(PUBLISHED).toISOString()).toBe("2027-01-04T03:00:00.000Z");
    expect(isAppealOpen(PUBLISHED, new Date("2027-01-04T02:59:59Z"))).toBe(true);
    expect(isAppealOpen(PUBLISHED, new Date("2027-01-04T03:00:00Z"))).toBe(false);
  });

  it("needs a published grade", () => {
    expect(isAppealOpen(null, new Date(PUBLISHED))).toBe(false);
  });
});

describe("correctedGrade", () => {
  it("weighs the parts like every other final grade", () => {
    expect(correctedGrade({ assignment: 80, uts: 70, uas: 90 }, DEFAULT_WEIGHTS)).toEqual({ final: 81, letter: "A-" });
  });

  it("says nothing while a part is missing or wrong", () => {
    expect(correctedGrade({ assignment: 80, uts: null, uas: 90 }, DEFAULT_WEIGHTS)).toBeNull();
    expect(correctedGrade({ assignment: 80, uts: 70, uas: undefined }, DEFAULT_WEIGHTS)).toBeNull();
  });
});
