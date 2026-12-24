/** Codes from the forms and the database functions. */
export const GRADE_ERRORS = [
  "weights_not_100",
  "invalid_score",
  "grades_published",
  "grades_incomplete",
  "nothing_to_publish",
  "reason_required",
  "note_required",
  "already_sent",
  "not_allowed",
  "unavailable",
] as const;
export type GradeError = (typeof GRADE_ERRORS)[number];
export const toGradeError = (value: unknown): GradeError =>
  GRADE_ERRORS.find((code) => code === value) ?? "unavailable";

export type GradeResult = { ok: true } | { ok: false; code: GradeError };
