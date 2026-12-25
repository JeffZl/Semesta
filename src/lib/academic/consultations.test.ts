import { describe, expect, it } from "vitest";

import { byDay, slotTimes, splitSlots } from "./consultations";

describe("slotTimes", () => {
  it("puts the slots one after the other", () => {
    const slots = slotTimes("2026-12-31", "10:00", 20, 3)!;
    expect(slots.map(({ startsAt }) => startsAt.toISOString().slice(11, 16))).toEqual(["03:00", "03:20", "03:40"]);
    expect(slots.at(-1)!.endsAt.toISOString()).toBe("2026-12-31T04:00:00.000Z");
  });

  it("may end at midnight, but not on the next day", () => {
    expect(slotTimes("2026-12-31", "23:00", 30, 2)).toHaveLength(2);
    expect(slotTimes("2026-12-31", "23:00", 30, 3)).toBeNull();
  });

  it("needs a real time", () => {
    expect(slotTimes("2026-12-31", "", 30, 1)).toBeNull();
    expect(slotTimes("2026-12-31", "10:00", 30, 0)).toBeNull();
  });
});

describe("splitSlots", () => {
  const now = new Date("2026-12-31T03:10:00Z");
  const slot = (startsAt: string, isBooked = true, cancelledAt: string | null = null) => ({
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 30 * 60_000).toISOString(),
    isBooked,
    cancelledAt,
  });

  it("keeps a running meeting with the coming ones, and leaves out free slots that have passed", () => {
    const running = slot("2026-12-31T03:00:00Z");
    const later = slot("2026-12-31T05:00:00Z", false);
    const over = slot("2026-12-30T03:00:00Z");
    const freeAndOver = slot("2026-12-31T03:00:00Z", false);
    const { upcoming, past } = splitSlots([later, over, running, freeAndOver], now);
    expect(upcoming).toEqual([running, later]);
    expect(past).toEqual([over]);
  });

  it("puts a cancelled meeting with the past ones", () => {
    const cancelled = slot("2027-01-02T03:00:00Z", true, "2026-12-31T01:00:00Z");
    expect(splitSlots([cancelled], now)).toEqual({ upcoming: [], past: [cancelled] });
  });
});

describe("byDay", () => {
  it("uses the day in Jakarta", () => {
    const days = byDay([{ startsAt: "2026-12-31T16:30:00Z" }, { startsAt: "2026-12-31T17:30:00Z" }]);
    expect(days.map(({ date }) => date)).toEqual(["2026-12-31", "2027-01-01"]);
  });
});
