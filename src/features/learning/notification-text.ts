import { useFormatter, useLocale, useTranslations } from "next-intl";

import { LONG_DAY, TIME } from "@/i18n/formats";
import type { Locale } from "@/i18n/locales";
import { localized } from "@/i18n/localized";
import { lastDayToPay } from "@/lib/academic/bills";
import { STUDENT_STATUSES } from "@/lib/academic/status";
import type { Json } from "@/lib/supabase/database.types";

/** Every message the database can save. */
export const MESSAGE_KEYS = [
  "session_rescheduled",
  "session_cancelled",
  "krs_submitted",
  "krs_approved",
  "krs_rejected",
  "waitlist_seat",
  "material_published",
  "syllabus_published",
  "assignment_posted",
  "scores_published",
  "group_placed",
  "group_removed",
  "group_submitted",
  "group_message",
  "question_asked",
  "question_answered",
  "answer_chosen",
  "message_received",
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
  "internship_submitted",
  "internship_approved",
  "internship_returned",
  "internship_supervisor",
  "logbook_written",
  "logbook_confirmed",
  "logbook_returned",
  "internship_report",
  "internship_report_returned",
  "internship_graded",
  "mbkm_submitted",
  "mbkm_passed_on",
  "mbkm_approved",
  "mbkm_supervisor",
  "mbkm_rejected",
  "mbkm_graded",
  "graduated",
  "graduation_rejected",
  "activity_waiting",
  "activity_approved",
  "activity_rejected",
  "clearance_done",
  "clearance_blocked",
  "ceremony_changed",
  "ceremony_cancelled",
  "orientation_changed",
  "orientation_group",
  "orientation_mentor",
  "orientation_certificate",
  "assistant_applied",
  "assistant_chosen",
  "assistant_approved",
  "assistant_rejected",
  "assistant_ended",
  "assistant_confirmed",
  "assistant_material",
  "assistant_scores",
  "assistant_hours",
  "assistant_hours_confirmed",
  "assistant_hours_returned",
  "status_changed",
  "scholarship_approved",
  "scholarship_rejected",
  "scholarship_ended",
  "relief_approved",
  "relief_rejected",
  "child_relief_approved",
  "bill_issued",
  "bill_due",
  "child_bill_issued",
  "child_bill_due",
  "child_grades_published",
  "child_absences",
  "event_changed",
  "event_cancelled",
  "request_passed_on",
  "request_rejected",
  "letter_ready",
  "leave_of_absence_requested",
  "appeal_submitted",
  "appeal_kept",
  "appeal_corrected",
  "appeal_refused",
  "correction_confirmed",
  "correction_refused",
  "consultation_open",
  "consultation_booked",
  "consultation_given_back",
  "consultation_cancelled",
  "consultation_note",
  "announcement",
  "announcement_class",
] as const;

type Tools = {
  t: ReturnType<typeof useTranslations<"notifications.messages">>;
  statuses: ReturnType<typeof useTranslations<"status.student">>;
  posts: ReturnType<typeof useTranslations<"assistants">>;
  format: ReturnType<typeof useFormatter>;
  locale: Locale;
};

/** Turns a saved message into a sentence. Names people wrote stay as they are. */
export const createNotificationText =
  ({ t, statuses, posts, format, locale }: Tools) =>
  (key: string, params: Json): string => {
    const known = MESSAGE_KEYS.find((candidate) => candidate === key);
    if (!known || !params || typeof params !== "object" || Array.isArray(params)) return t("unknown");
    const text = (name: string) => (typeof params[name] === "string" ? params[name] : "");
    const moment = (name: string) =>
      Number.isNaN(Date.parse(text(name))) ? "" : format.dateTime(new Date(text(name)), { ...LONG_DAY, ...TIME });
    // An assistant helps a class or works for a unit.
    const post =
      text("unit") ||
      posts("className", { course: localized(params.course ?? null, locale), section: text("section") });
    return t(known, {
      post,
      course: localized(params.course ?? null, locale),
      section: text("section"),
      title: text("title"),
      student: text("student"),
      name: text("name"),
      reason: text("reason"),
      note: text("note"),
      type: text("type"),
      letter: text("letter"),
      kind: text("kind"),
      location: text("location"),
      place: text("place"),
      status: statuses(STUDENT_STATUSES.find((status) => status === params.status) ?? "pending"),
      number: Number(params.number ?? 0),
      // As text, because a year has no separator for thousands.
      year: String(params.year ?? ""),
      sks: Number(params.sks ?? 0),
      points: Number(params.points ?? 0),
      to: moment("to"),
      starts: moment("starts_at"),
      due: moment("due"),
      // For bills, which are due at the end of a day.
      day: moment("due") && format.dateTime(lastDayToPay(text("due")), LONG_DAY),
    });
  };

/** The same in the language of the page. */
export function useNotificationText() {
  return createNotificationText({
    t: useTranslations("notifications.messages"),
    statuses: useTranslations("status.student"),
    posts: useTranslations("assistants"),
    format: useFormatter(),
    locale: useLocale(),
  });
}
