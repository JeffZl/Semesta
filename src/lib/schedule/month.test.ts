import { describe, expect, it } from "vitest";

import { addMonths, isIsoMonth, lastDayOf, monthWeeks, weekSegments } from "./month";

describe("months", () => {
  it("moves across years and knows the last day", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(lastDayOf("2028-02")).toBe("2028-02-29");
  });

  it("accepts only real months", () => {
    expect(["2026-12", "2026-13", "2026-1", undefined].map(isIsoMonth)).toEqual([true, false, false, false]);
  });
});

describe("monthWeeks", () => {
  it("covers the whole month in full weeks from Monday", () => {
    const weeks = monthWeeks("2026-12");
    expect(weeks).toHaveLength(5);
    expect(weeks[0]![0]).toBe("2026-11-30");
    expect(weeks.at(-1)!.at(-1)).toBe("2027-01-03");
    expect(monthWeeks("2027-02")).toHaveLength(4);
  });
});

describe("weekSegments", () => {
  const week = monthWeeks("2026-12")[3]!;

  it("cuts long items at the edges of the week and skips the rest", () => {
    const items = [
      { startsOn: "2026-11-16", endsOn: "2027-01-03" },
      { startsOn: "2026-12-25", endsOn: "2026-12-25" },
      { startsOn: "2026-12-26", endsOn: "2026-12-30" },
      { startsOn: "2026-12-28", endsOn: "2026-12-29" },
    ];
    expect(weekSegments(items, week).map(({ column, span }) => [column, span])).toEqual([
      [1, 7],
      [5, 1],
      [6, 2],
    ]);
  });
});
