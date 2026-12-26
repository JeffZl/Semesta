/** Codes from the forms and from the payment functions. */
export const PAYMENT_ERRORS = [
  "bank_required",
  "already_paid",
  "number_expired",
  "part_paid",
  "invalid_parts",
  "bill_late",
  "too_small",
  "invalid_amount",
  "description_required",
  "demo_off",
  "demo_row_protected",
  "short_semester",
  "not_found",
  "not_allowed",
  "unavailable",
] as const;
export type PaymentError = (typeof PAYMENT_ERRORS)[number];
export const toPaymentError = (value: unknown): PaymentError =>
  PAYMENT_ERRORS.find((code) => code === value) ?? "unavailable";

type Failure = { ok: false; code: PaymentError };
export type PaymentResult = { ok: true } | Failure;
export type CountResult = { ok: true; count: number } | Failure;
