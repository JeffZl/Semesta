import { describe, expect, it } from "vitest";

import { addDays, atJakarta, daysBetween, isWeekend, jakartaDate, mondayOf, weekdayOf } from "./dates";

describe("jakartaDate", () => {
  it("changes day at midnight in Jakarta, not in UTC", () => {
    expect(jakartaDate(new Date("2026-12-31T16:59:59Z"))).toBe("2026-12-31");
    expect(jakartaDate(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
  });
});

describe("atJakarta", () => {
  it("is seven hours behind in UTC", () => {
    expect(atJakarta("2027-01-01", "06:30").toISOString()).toBe("2026-12-31T23:30:00.000Z");
  });
});

describe("day arithmetic", () => {
  it("crosses months, years, and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(daysBetween("2026-12-24", "2027-01-04")).toBe(11);
    expect(daysBetween("2027-01-04", "2026-12-24")).toBe(-11);
  });

  it.each([
    ["2026-12-21", 1, "2026-12-21", false],
    ["2026-12-25", 5, "2026-12-21", false],
    ["2026-12-26", 6, "2026-12-21", true],
    ["2026-12-27", 7, "2026-12-21", true],
  ])("%s is weekday %i of the week from %s", (date, weekday, monday, weekend) => {
    expect(weekdayOf(date)).toBe(weekday);
    expect(mondayOf(date)).toBe(monday);
    expect(isWeekend(date)).toBe(weekend);
  });
});
