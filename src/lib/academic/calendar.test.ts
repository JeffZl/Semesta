import { describe, expect, it } from "vitest";

import { calendarPhase, importantDates } from "./calendar";

const item = (kind: string, startsOn: string, endsOn = startsOn) => ({ kind, startsOn, endsOn });

describe("calendarPhase", () => {
  it.each([
    ["2026-12-20", "upcoming"],
    ["2026-12-21", "current"],
    ["2026-12-24", "current"],
    ["2026-12-25", "past"],
  ])("on %s the item is %s", (today, phase) => {
    expect(calendarPhase(item("uts", "2026-12-21", "2026-12-24"), today)).toBe(phase);
  });
});

describe("importantDates", () => {
  const lectures = item("lectures", "2026-11-16", "2027-01-03");
  const uts = item("uts", "2027-01-04", "2027-01-09");
  const christmas = item("holiday", "2026-12-25");

  it("counts down across a new year, past a holiday", () => {
    const result = importantDates([uts, christmas, lectures], "2026-12-24");
    expect(result.current).toEqual([lectures]);
    expect(result.next).toEqual({ item: uts, daysLeft: 11 });
  });

  it("shows a holiday while it lasts", () => {
    expect(importantDates([uts, christmas, lectures], "2026-12-25").current).toEqual([lectures, christmas]);
  });

  it("has nothing to count down to at the end", () => {
    expect(importantDates([uts], "2027-02-01")).toEqual({ current: [], next: null });
  });
});
