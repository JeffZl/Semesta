import { describe, expect, it } from "vitest";

import { attendanceStanding, canOpenAttendance, canRequestLeave, MAX_ABSENCES } from "./attendance";
import type { AttendanceStatus, SessionType } from "./session-strip";

const rows = (absences: number, extra: { type: SessionType; status: AttendanceStatus }[] = []) => [
  ...Array.from({ length: absences }, () => ({ type: "lecture" as const, status: "absent" as const })),
  ...extra,
];

describe("attendanceStanding", () => {
  it.each([
    [0, 3, true, false],
    [1, 2, true, false],
    [2, 1, true, true],
    [3, 0, true, true],
    [4, 0, false, true],
  ])("%i absences leave %i", (absences, left, canSitUas, isWarning) => {
    expect(attendanceStanding(rows(absences))).toEqual({ absences, left, canSitUas, isWarning });
  });

  it("does not count late, leave, or exams as absences", () => {
    const extra = [
      { type: "lecture", status: "late" },
      { type: "lecture", status: "excused" },
      { type: "lecture", status: "present" },
      { type: "uts", status: "absent" },
    ] as const;
    expect(attendanceStanding(rows(3, [...extra])).absences).toBe(3);
  });

  it("matches the 75% rule over 14 lectures", () => {
    expect(MAX_ABSENCES).toBe(3);
    expect((14 - MAX_ABSENCES) / 14).toBeGreaterThanOrEqual(0.75);
    expect((14 - MAX_ABSENCES - 1) / 14).toBeLessThan(0.75);
  });
});

const session = { startsAt: "2026-12-24T13:00:00+07:00", endsAt: "2026-12-24T15:30:00+07:00", isCancelled: false };

describe("canOpenAttendance", () => {
  it.each([
    ["12:44:59", false],
    ["12:45:00", true],
    ["15:29:59", true],
    ["15:30:00", false],
  ])("at %s: %s", (time, expected) => {
    expect(canOpenAttendance(session, new Date(`2026-12-24T${time}+07:00`))).toBe(expected);
  });
  it("is never possible for a cancelled session", () => {
    expect(canOpenAttendance({ ...session, isCancelled: true }, new Date("2026-12-24T13:10:00+07:00"))).toBe(false);
  });
});

describe("canRequestLeave", () => {
  const lecture = { ...session, type: "lecture" as SessionType, status: null, hasOpenRequest: false };
  const now = new Date("2026-12-24T10:00:00+07:00");
  it("allows a lecture to come, or one from the last 7 days", () => {
    expect(canRequestLeave(lecture, now)).toBe(true);
    expect(canRequestLeave({ ...lecture, status: "absent" }, new Date("2026-12-31T15:30:00+07:00"))).toBe(true);
    expect(canRequestLeave({ ...lecture, status: "absent" }, new Date("2026-12-31T15:30:01+07:00"))).toBe(false);
  });
  it.each([
    { type: "uts" as const },
    { isCancelled: true },
    { hasOpenRequest: true },
    { status: "present" as const },
    { status: "late" as const },
    { status: "excused" as const },
  ])("refuses %j", (change) => {
    expect(canRequestLeave({ ...lecture, ...change }, now)).toBe(false);
  });
});
