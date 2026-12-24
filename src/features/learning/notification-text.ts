import { useLocale, useTranslations } from "next-intl";

import { localized } from "@/i18n/localized";
import type { Json } from "@/lib/supabase/database.types";

import { useDayTime } from "./moment";

/** Every message the database can save. */
export const MESSAGE_KEYS = [
  "session_rescheduled",
  "session_cancelled",
  "krs_submitted",
  "krs_approved",
  "krs_rejected",
  "material_published",
  "assignment_posted",
  "scores_published",
  "leave_requested",
  "leave_approved",
  "leave_rejected",
  "exam_seats",
  "grades_published",
  "grades_reopened",
  "lecturer_message",
  "announcement",
  "announcement_class",
] as const;

/** Turns a saved message into a sentence in the reader's language. Names people wrote stay as they are. */
export function useNotificationText() {
  const t = useTranslations("notifications.messages");
  const locale = useLocale();
  const dayTime = useDayTime();

  return (key: string, params: Json): string => {
    const known = MESSAGE_KEYS.find((candidate) => candidate === key);
    if (!known || !params || typeof params !== "object" || Array.isArray(params)) return t("unknown");
    const text = (name: string) => (typeof params[name] === "string" ? params[name] : "");
    const moment = (name: string) => (Number.isNaN(Date.parse(text(name))) ? "" : dayTime(text(name)));
    return t(known, {
      course: localized(params.course ?? null, locale),
      section: text("section"),
      title: text("title"),
      student: text("student"),
      reason: text("reason"),
      note: text("note"),
      type: text("type"),
      number: Number(params.number ?? 0),
      sks: Number(params.sks ?? 0),
      to: moment("to"),
      due: moment("due"),
    });
  };
}
