import type { Json } from "@/lib/supabase/database.types";

import { DEFAULT_LOCALE, type Locale } from "./locales";

/** Picks a stored name in the visitor's language. Indonesian is always there and is the fallback. */
export function localized(value: Json, locale: Locale): string {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return "";
  const text = value[locale] || value[DEFAULT_LOCALE];
  return typeof text === "string" ? text : "";
}
