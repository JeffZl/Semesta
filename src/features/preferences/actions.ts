"use server";

import { cookies } from "next/headers";
import { z } from "zod";

import { setDeviceLocale } from "@/features/push/device";
import { LOCALE_COOKIE, LOCALES } from "@/i18n/locales";

const localeSchema = z.enum(LOCALES);
const ONE_YEAR = 60 * 60 * 24 * 365;

/** Saves the language in a cookie, not the profile: visitors share the demo accounts. */
export async function setLocale(value: unknown): Promise<{ ok: true } | { ok: false; code: "invalid_locale" }> {
  const parsed = localeSchema.safeParse(value);
  if (!parsed.success) return { ok: false, code: "invalid_locale" };

  (await cookies()).set(LOCALE_COOKIE, parsed.data, {
    path: "/",
    maxAge: ONE_YEAR,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  await setDeviceLocale(parsed.data);
  return { ok: true };
}
