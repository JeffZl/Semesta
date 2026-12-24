import { useFormatter, useLocale, useTranslations } from "next-intl";

import { LONG_DAY } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { lastDayToPay } from "@/lib/academic/bills";
import { STUDENT_STATUSES } from "@/lib/academic/status";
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
  "thesis_submitted",
  "thesis_approved",
  "thesis_returned",
  "thesis_supervisor",
  "guidance_logged",
  "guidance_confirmed",
  "guidance_returned",
  "seminar_passed",
  "seminar_repeated",
  "defense_approved",
  "defense_scheduled",
  "defense_passed",
  "defense_revisions",
  "defense_failed",
  "revisions_confirmed",
  "thesis_final",
  "thesis_graded",
  "graduated",
  "status_changed",
  "bill_issued",
  "bill_due",
  "child_bill_issued",
  "child_bill_due",
  "child_grades_published",
  "child_absences",
  "announcement",
  "announcement_class",
] as const;

/** Turns a saved message into a sentence in the reader's language. Names people wrote stay as they are. */
export function useNotificationText() {
  const t = useTranslations("notifications.messages");
  const statuses = useTranslations("status.student");
  const locale = useLocale();
  const dayTime = useDayTime();
  const format = useFormatter();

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
      letter: text("letter"),
      kind: text("kind"),
      status: statuses(STUDENT_STATUSES.find((status) => status === params.status) ?? "pending"),
      number: Number(params.number ?? 0),
      sks: Number(params.sks ?? 0),
      to: moment("to"),
      due: moment("due"),
      // For bills, which are due at the end of a day.
      day: moment("due") && format.dateTime(lastDayToPay(text("due")), LONG_DAY),
    });
  };
}
