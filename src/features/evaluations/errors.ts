/** Codes from the form and the database function. */
export const EVALUATION_ERRORS = [
  "evaluation_incomplete",
  "evaluation_answered",
  "evaluation_closed",
  "demo_row_protected",
  "not_allowed",
  "unavailable",
] as const;
export type EvaluationError = (typeof EVALUATION_ERRORS)[number];
export const toEvaluationError = (value: unknown): EvaluationError =>
  EVALUATION_ERRORS.find((code) => code === value) ?? "unavailable";
export type EvaluationResult = { ok: true } | { ok: false; code: EvaluationError };
