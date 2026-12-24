import { z } from "zod";

import { DEMO_LOGINS } from "@/lib/demo/accounts";

export const loginSchema = z.object({
  email: z.email({ error: "invalid_email" }).max(200, { error: "invalid_email" }),
  password: z.string().min(1, { error: "password_required" }).max(200, { error: "invalid_credentials" }),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const demoLoginSchema = z.enum(DEMO_LOGINS);

export const AUTH_ERRORS = [
  "invalid_email",
  "password_required",
  "invalid_credentials",
  "too_many_attempts",
  "no_profile",
  "demo_off",
  "unavailable",
] as const;
export type AuthError = (typeof AUTH_ERRORS)[number];

export const isAuthError = (value: unknown): value is AuthError => (AUTH_ERRORS as readonly unknown[]).includes(value);
