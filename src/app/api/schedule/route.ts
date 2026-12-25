import { getLocale, getTranslations } from "next-intl/server";

import { getSemesterSchedule } from "@/features/schedule/calendar-file";
import { localized } from "@/i18n/localized";
import { jakartaDate } from "@/lib/academic/dates";
import { getProfile } from "@/lib/auth/session";
import { buildCalendar } from "@/lib/schedule/ics";

const refuse = (code: string, status: number) => Response.json({ code }, { status });

/**
 * This semester's sessions for a calendar app. The meeting link stays out: the event leads to the session's page,
 * which checks who is asking and opens the link on time.
 */
export async function GET(request: Request) {
  const profile = await getProfile();
  if (!profile) return refuse("not_allowed", 401);
  const entries = await getSemesterSchedule(profile.role);
  if (entries.length === 0) return refuse("not_found", 404);

  const locale = await getLocale();
  const t = await getTranslations("schedule");
  const { origin } = new URL(request.url);
  const { role } = profile;
  const events = entries.map((entry) => {
    const course = localized(entry.course, locale);
    const title = entry.type === "lecture" ? course : t("file.exam", { exam: t(`type.${entry.type}`), course });
    const session = t("classLine", {
      section: entry.section,
      session: t("sessionNumber", { number: entry.number }),
    });
    return {
      id: entry.id,
      startsAt: entry.startsAt,
      endsAt: entry.endsAt,
      title: entry.isCancelled ? t("file.cancelled", { title }) : title,
      location: entry.mode === "online" ? t("online") : (entry.room ?? ""),
      description: [session, entry.lecturerName, entry.topic, entry.changeReason].filter(Boolean).join("\n"),
      url:
        role === "parent"
          ? `${origin}/parent/schedule?date=${jakartaDate(new Date(entry.startsAt))}`
          : `${origin}/${role}/schedule/${entry.id}`,
      isCancelled: entry.isCancelled,
    };
  });

  return new Response(buildCalendar(t("file.name"), events, new Date()), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'attachment; filename="semesta-schedule.ics"',
      "cache-control": "private, no-store",
    },
  });
}
