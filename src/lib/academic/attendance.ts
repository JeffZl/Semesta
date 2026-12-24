import type { AttendanceStatus, SessionType } from "./session-strip";

/** 14 lectures, without UTS and UAS. */
export const LECTURE_COUNT = 14;
export const MINIMUM_ATTENDANCE = 0.75;
/** 3 of 14: a fourth absence leaves 10 of 14, which is 71%. */
export const MAX_ABSENCES = Math.floor(LECTURE_COUNT * (1 - MINIMUM_ATTENDANCE));
export const CHECK_IN_OPENS_MINUTES = 15;
export const LEAVE_DAYS_AFTER = 7;

type Attended = { type: SessionType; status: AttendanceStatus };

/** Absences in lectures only. Late counts as attended, and approved leave is not an absence. */
export const countAbsences = (rows: readonly Attended[]): number =>
  rows.filter(({ type, status }) => type === "lecture" && status === "absent").length;

export type AttendanceStanding = { absences: number; left: number; canSitUas: boolean; isWarning: boolean };

/** Warns when one absence or none is left. */
export function attendanceStanding(rows: readonly Attended[]): AttendanceStanding {
  const absences = countAbsences(rows);
  const left = Math.max(0, MAX_ABSENCES - absences);
  return { absences, left, canSitUas: absences <= MAX_ABSENCES, isWarning: left <= 1 };
}

type Times = { startsAt: string; endsAt: string; isCancelled: boolean };

/** Attendance can be opened from 15 minutes before the start until the end. */
export function canOpenAttendance({ startsAt, endsAt, isCancelled }: Times, now: Date): boolean {
  return (
    !isCancelled &&
    now.getTime() >= Date.parse(startsAt) - CHECK_IN_OPENS_MINUTES * 60_000 &&
    now.getTime() < Date.parse(endsAt)
  );
}

/** Leave is for a lecture to come, or for one that ended at most 7 days ago. */
export function canRequestLeave(
  session: Times & { type: SessionType; status: AttendanceStatus | null; hasOpenRequest: boolean },
  now: Date,
): boolean {
  return (
    session.type === "lecture" &&
    !session.isCancelled &&
    !session.hasOpenRequest &&
    (session.status === null || session.status === "absent") &&
    now.getTime() <= Date.parse(session.endsAt) + LEAVE_DAYS_AFTER * 86_400_000
  );
}
