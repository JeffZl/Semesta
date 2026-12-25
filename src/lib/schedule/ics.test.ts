import { describe, expect, it } from "vitest";

import { buildCalendar, type CalendarEvent } from "./ics";

const event: CalendarEvent = {
  id: "abc",
  startsAt: "2026-12-24T03:00:00.000Z",
  endsAt: "2026-12-24T05:30:00.000Z",
  title: "Basis Data",
  location: "A201",
  description: "Kelas A",
  url: "https://example.com/student/schedule/abc",
  isCancelled: false,
};
const NOW = new Date("2026-12-20T00:00:00Z");
const build = (values: Partial<CalendarEvent> = {}) => buildCalendar("Jadwal", [{ ...event, ...values }], NOW);
/** As a calendar app reads it: continued lines joined again. */
const unfold = (file: string) => file.replaceAll("\r\n ", "").split("\r\n");

describe("buildCalendar", () => {
  it("writes the times in UTC and one event per session", () => {
    const lines = unfold(build());
    expect(lines).toContain("DTSTART:20261224T030000Z");
    expect(lines).toContain("DTEND:20261224T053000Z");
    expect(lines).toContain("UID:abc@semesta");
    expect(lines).toContain("STATUS:CONFIRMED");
    expect(lines.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(1);
    expect(lines.slice(-2)).toEqual(["END:VCALENDAR", ""]);
  });

  it("keeps the same ID when a session moves, and marks a cancelled one", () => {
    const moved = unfold(build({ startsAt: "2026-12-26T02:00:00Z", isCancelled: true }));
    expect(moved).toContain("UID:abc@semesta");
    expect(moved).toContain("STATUS:CANCELLED");
  });

  it("escapes text, so nobody can add lines to someone's calendar", () => {
    const lines = unfold(build({ description: "Bab 1; 2, 3\\4\r\nEND:VEVENT\nX:1" }));
    expect(lines).toContain("DESCRIPTION:Bab 1\\; 2\\, 3\\\\4\\nEND:VEVENT\\nX:1");
    expect(lines.filter((line) => line === "END:VEVENT")).toHaveLength(1);
  });

  it("folds long lines at 75 bytes without breaking a character", () => {
    const title = "数据库系统与应用".repeat(12);
    const file = build({ title });
    for (const line of file.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(file).not.toContain("\uFFFD");
    expect(unfold(file)).toContain(`SUMMARY:${title}`);
  });
});
