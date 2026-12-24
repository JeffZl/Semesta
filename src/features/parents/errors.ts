export const RELATIONSHIPS = ["father", "mother", "guardian"] as const;

/** Codes from the form and from link_parent and unlink_parent. */
export const PARENT_ERRORS = [
  "student_required",
  "relationship_required",
  "parent_required",
  "name_required",
  "already_linked",
  "demo_row_protected",
  "not_found",
  "not_allowed",
  "unavailable",
] as const;
export type ParentError = (typeof PARENT_ERRORS)[number];
export const toParentError = (value: unknown): ParentError =>
  PARENT_ERRORS.find((code) => code === value) ?? "unavailable";
export type ParentResult = { ok: true } | { ok: false; code: ParentError };
