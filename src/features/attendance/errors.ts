/** Codes from the signed QR code, the forms, and the database functions. */
export const ATTENDANCE_ERRORS = [
  "invalid_code",
  "expired_code",
  "not_enrolled",
  "not_open",
  "nothing_open",
  "not_registered",
  "no_seat",
  "first_years_only",
  "check_in_closed",
  "students_only",
  "closed",
  "closed_by_lecturer",
  "uas_blocked",
  "too_early",
  "session_over",
  "session_cancelled",
  "reason_required",
  "grades_published",
  "not_allowed",
  "unavailable",
] as const;
export type AttendanceError = (typeof ATTENDANCE_ERRORS)[number];
export const toAttendanceError = (value: unknown): AttendanceError =>
  ATTENDANCE_ERRORS.find((code) => code === value) ?? "unavailable";

export type AttendanceResult = { ok: true } | { ok: false; code: AttendanceError };
