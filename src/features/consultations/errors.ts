/** Codes from the forms and the database functions for consultations with the dosen wali. */
export const CONSULTATION_ERRORS = [
  "date_required",
  "time_required",
  "invalid_time",
  "invalid_slots",
  "room_required",
  "meeting_url_required",
  "lecturer_busy",
  "too_many_slots",
  "topic_required",
  "reason_required",
  "too_long",
  "slot_taken",
  "slot_gone",
  "has_booking",
  "student_busy",
  "too_late",
  "too_early",
  "demo_row_protected",
  "not_allowed",
  "unavailable",
] as const;
export type ConsultationError = (typeof CONSULTATION_ERRORS)[number];
export const toConsultationError = (value: unknown): ConsultationError =>
  CONSULTATION_ERRORS.find((code) => code === value) ?? "unavailable";
export type ConsultationResult = { ok: true } | { ok: false; code: ConsultationError };
