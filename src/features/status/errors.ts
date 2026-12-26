/** Codes from the form and from set_student_status and close_krs_period. */
export const STATUS_ERRORS = [
  "reason_required",
  "has_krs",
  "krs_open",
  "has_mbkm",
  "short_semester",
  "no_semester",
  "demo_row_protected",
  "not_allowed",
  "unavailable",
] as const;
export type StatusError = (typeof STATUS_ERRORS)[number];
export const toStatusError = (value: unknown): StatusError =>
  STATUS_ERRORS.find((code) => code === value) ?? "unavailable";

type Failure = { ok: false; code: StatusError };
export type StatusResult = { ok: true } | Failure;
export type CountResult = { ok: true; count: number } | Failure;
