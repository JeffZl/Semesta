export const PUSH_ERRORS = ["push_off", "push_unsupported", "push_failed", "not_allowed", "unavailable"] as const;
export type PushError = (typeof PUSH_ERRORS)[number];
export type PushResult = { ok: true } | { ok: false; code: PushError };
