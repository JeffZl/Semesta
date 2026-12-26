/** Codes from the forms and the database functions for letters, cuti, and grade appeals. */
export const SERVICE_ERRORS = [
  "reason_required",
  "recipient_required",
  "note_required",
  "too_long",
  "invalid_score",
  "nothing_changed",
  "uas_blocked",
  "grades_open",
  "grade_moved",
  "already_appealed",
  "appeal_closed",
  "already_waiting",
  "already_decided",
  "not_your_turn",
  "request_outdated",
  "no_semester",
  "not_active",
  "not_studying",
  "has_krs",
  "has_mbkm",
  "short_semester",
  "demo_row_protected",
  "not_allowed",
  "unavailable",
] as const;
export type ServiceError = (typeof SERVICE_ERRORS)[number];
export const toServiceError = (value: unknown): ServiceError =>
  SERVICE_ERRORS.find((code) => code === value) ?? "unavailable";
export type ServiceResult = { ok: true } | { ok: false; code: ServiceError };
