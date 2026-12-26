/** Codes from the forms and the database functions for first-year students and the PKKMB. */
export const FIRST_YEAR_ERRORS = [
  "title_required",
  "location_required",
  "body_required",
  "too_long",
  "invalid_dates",
  "day_over",
  "certificates_issued",
  "has_visitors",
  "check_in_closed",
  "first_years_only",
  "mentor_required",
  "mentor_not_allowed",
  "mentor_taken",
  "group_required",
  "group_not_empty",
  "no_groups",
  "no_semester",
  "demo_row_protected",
  "not_found",
  "not_allowed",
  "unavailable",
] as const;
export type FirstYearError = (typeof FIRST_YEAR_ERRORS)[number];
export const toFirstYearError = (value: unknown): FirstYearError =>
  FIRST_YEAR_ERRORS.find((code) => code === value) ?? "unavailable";
export type FirstYearResult = { ok: true } | { ok: false; code: FirstYearError };
