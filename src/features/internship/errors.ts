/** Codes from the forms, the file check, and the database functions. */
export const INTERNSHIP_ERRORS = [
  "place_required",
  "location_required",
  "plan_required",
  "mentor_required",
  "invalid_dates",
  "supervisor_required",
  "note_required",
  "invalid_date",
  "activity_required",
  "entry_exists",
  "already_reviewed",
  "logbook_missing",
  "invalid_score",
  "not_registered",
  "wrong_step",
  "file_required",
  "file_type",
  "pdf_only",
  "file_size",
  "upload_failed",
  "upload_missing",
  "upload_limit",
  "not_allowed",
  "unavailable",
] as const;
export type InternshipError = (typeof INTERNSHIP_ERRORS)[number];
export const toInternshipError = (value: unknown): InternshipError =>
  INTERNSHIP_ERRORS.find((code) => code === value) ?? "unavailable";

export type InternshipResult = { ok: true } | { ok: false; code: InternshipError };
