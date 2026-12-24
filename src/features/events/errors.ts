/** Codes from the forms, the poster check, and the database functions. */
export const EVENT_ERRORS = [
  "title_required",
  "description_required",
  "location_required",
  "date_required",
  "invalid_time",
  "deadline_required",
  "invalid_deadline",
  "invalid_quota",
  "quota_too_small",
  "too_long",
  "file_type",
  "file_size",
  "upload_failed",
  "upload_missing",
  "upload_limit",
  "event_over",
  "event_has_attendees",
  "event_full",
  "registration_closed",
  "too_early",
  "demo_row_protected",
  "not_found",
  "not_allowed",
  "unavailable",
] as const;
export type EventError = (typeof EVENT_ERRORS)[number];
export const toEventError = (value: unknown): EventError =>
  EVENT_ERRORS.find((code) => code === value) ?? "unavailable";
export type EventResult = { ok: true } | { ok: false; code: EventError };
