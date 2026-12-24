/** Codes from the forms, the file check, and the database functions. */
export const THESIS_ERRORS = [
  "title_required",
  "abstract_required",
  "supervisor_required",
  "note_required",
  "notes_required",
  "invalid_date",
  "meeting_exists",
  "already_reviewed",
  "not_registered",
  "wrong_step",
  "seminar_missing",
  "meetings_missing",
  "approval_missing",
  "invalid_time",
  "room_required",
  "meeting_url_required",
  "examiners_required",
  "examiner_is_supervisor",
  "scores_exist",
  "lecturer_busy",
  "student_busy",
  "room_busy",
  "defense_not_started",
  "invalid_score",
  "scores_missing",
  "result_mismatch",
  "final_missing",
  "file_required",
  "file_type",
  "pdf_only",
  "file_size",
  "upload_failed",
  "upload_missing",
  "upload_limit",
  "not_ready",
  "not_allowed",
  "unavailable",
] as const;
export type ThesisError = (typeof THESIS_ERRORS)[number];
export const toThesisError = (value: unknown): ThesisError =>
  THESIS_ERRORS.find((code) => code === value) ?? "unavailable";

/** The lecturer is only there when their own schedule is the problem. */
export type ThesisResult = { ok: true } | { ok: false; code: ThesisError; lecturerId?: string };
