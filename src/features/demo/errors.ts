export const DEMO_ERRORS = [
  "not_allowed",
  "demo_off",
  "accounts_missing",
  "real_rows_in_the_way",
  "demo_data_missing",
  "unavailable",
] as const;
export type DemoError = (typeof DEMO_ERRORS)[number];

/** The database raises these codes as messages. Anything else is unexpected. */
export const toDemoError = (message: string): DemoError =>
  DEMO_ERRORS.find((code) => code === message) ?? "unavailable";
