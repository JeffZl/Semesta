/** Codes from the forms and from the functions for scholarships and relief. */
export const AID_ERRORS = [
  "title_required",
  "description_too_long",
  "invalid_percent",
  "percent_locked",
  "invalid_quota",
  "quota_too_small",
  "invalid_gpa",
  "invalid_date",
  "has_applications",
  "scholarship_closed",
  "scholarship_full",
  "gpa_too_low",
  "already_applied",
  "student_inactive",
  "reason_required",
  "note_required",
  "already_decided",
  "already_paid",
  "part_paid",
  "has_scholarship",
  "has_discount",
  "invalid_amount",
  "demo_row_protected",
  "not_found",
  "not_allowed",
  "unavailable",
] as const;
export type AidError = (typeof AID_ERRORS)[number];
export const toAidError = (value: unknown): AidError => AID_ERRORS.find((code) => code === value) ?? "unavailable";
export type AidResult = { ok: true } | { ok: false; code: AidError };
