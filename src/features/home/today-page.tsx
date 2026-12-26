import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { AssistantCallout } from "@/features/assistants/callout";
import { AssistantTasksCallout } from "@/features/assistants/pages";
import { AttendanceWarnings, LeaveCallout } from "@/features/attendance/home-warnings";
import { ImportantDates } from "@/features/calendar/important-dates";
import { getAppointments } from "@/features/consultations/queries";
import { LiveClassButton } from "@/features/demo/live-class-button";
import { EvaluationCallout } from "@/features/evaluations/open-evaluations";
import { HomeEvents } from "@/features/events/home-events";
import { FirstYearCallout } from "@/features/first-year/callout";
import { GraduationCallout } from "@/features/graduation/callout";
import { KrsCallout } from "@/features/krs/krs-callout";
import { HomeAnnouncements, HomeTasks } from "@/features/learning/home-sections";
import { OpenBills } from "@/features/payments/bill-parts";
import { getOwnStudentId } from "@/features/records/queries";
import { LowGpaCallout } from "@/features/records/low-gpa";
import { DayTimeline } from "@/features/schedule/day-timeline";
import { getSchedule, withOwnStatus } from "@/features/schedule/queries";
import type { ScheduleRole } from "@/features/schedule/types";
import { ServicesCallout } from "@/features/services/pages";
import { InternshipCallout } from "@/features/internship/callout";
import { MbkmCallout } from "@/features/mbkm/pages";
import { ThesisCallout } from "@/features/thesis/callout";
import { FULL_DATE, LONG_DAY, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { addDays, atJakarta, jakartaDate } from "@/lib/academic/dates";
import { nextSession } from "@/lib/academic/session-time";

const LOOK_AHEAD_DAYS = 14;

type Props = { role: ScheduleRole; profileId: string; canStartLiveClass?: boolean };

/** Hari Ini for students and lecturers: today first, then what comes next. */
export async function TodayPage({ role, profileId, canStartLiveClass = false }: Props) {
  const now = new Date();
  const today = jakartaDate(now);
  const isToday = (moment: string | null) => moment !== null && jakartaDate(new Date(moment)) === today;

  const t = await getTranslations("home");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();
  const locale = await getLocale();
  const studentId = role === "student" ? await getOwnStudentId(profileId) : null;
  const planned = await getSchedule(atJakarta(today, "00:00"), atJakarta(addDays(today, LOOK_AHEAD_DAYS), "00:00"));
  const entries = role === "student" ? await withOwnStatus(planned) : planned;

  const todays = entries.filter((entry) => isToday(entry.startsAt) || isToday(entry.originalStartsAt));
  const appointments = await getAppointments(atJakarta(today, "00:00"), atJakarta(addDays(today, 1), "00:00"));
  const upcoming = nextSession(
    entries.filter((entry) => !isToday(entry.startsAt)),
    now,
  );

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-bold">{nav("today.label")}</h1>
        <p className="text-muted-foreground">{format.dateTime(now, { weekday: "long", ...FULL_DATE })}</p>
      </div>
      {role === "student" ? <FirstYearCallout /> : null}
      <ThesisCallout role={role} />
      <InternshipCallout role={role} studentId={studentId} />
      {role === "lecturer" ? <MbkmCallout role="lecturer" /> : null}
      {role === "lecturer" ? <AssistantTasksCallout role="lecturer" /> : <AssistantCallout profileId={profileId} />}
      {role === "student" ? (
        <GraduationCallout role="student" studentId={studentId} />
      ) : (
        <GraduationCallout role="lecturer" />
      )}
      <KrsCallout role={role} profileId={profileId} />
      {role === "student" ? <EvaluationCallout /> : null}
      {role === "lecturer" ? <ServicesCallout role="lecturer" /> : null}
      {role === "lecturer" ? <LeaveCallout /> : <LowGpaCallout profileId={profileId} />}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <section className="flex min-w-0 flex-col gap-4">
            <h2 className="text-lg font-bold">{t(role === "student" ? "classesToday" : "teachingToday")}</h2>
            {todays.length + appointments.length > 0 ? (
              <DayTimeline
                role={role}
                date={today}
                entries={todays}
                appointments={appointments}
                now={now.toISOString()}
                highlightNext
              />
            ) : (
              <p className="text-muted-foreground">{t("noClasses")}</p>
            )}
          </section>
          {studentId ? <OpenBills studentId={studentId} path="/student/payments" /> : null}
          {role === "student" ? <AttendanceWarnings profileId={profileId} /> : null}
          <HomeEvents role={role} profileId={profileId} />
          <HomeTasks role={role} profileId={profileId} />
          <HomeAnnouncements />
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t("nextClass")}</h2>
            {upcoming ? (
              <div className="flex flex-col">
                <Link
                  href={`/${role}/schedule/${upcoming.id}`}
                  className="flex min-h-11 min-w-11 items-center font-medium underline-offset-4 hover:underline"
                >
                  {localized(upcoming.course, locale)}
                </Link>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {format.dateTime(new Date(upcoming.startsAt), { ...LONG_DAY, ...TIME })}
                  <span className="block">{upcoming.mode === "online" ? t("online") : upcoming.room}</span>
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground">{t("noNextClass")}</p>
            )}
            <Button asChild variant="outline" className="self-start">
              <Link href={`/${role}/schedule`}>{t("openSchedule")}</Link>
            </Button>
          </section>
          <ImportantDates calendarHref={`/${role}/calendar`} />
          {canStartLiveClass ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-bold">{t("tryLive")}</h2>
              <p className="text-muted-foreground">{t("tryLiveHint")}</p>
              <LiveClassButton />
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
