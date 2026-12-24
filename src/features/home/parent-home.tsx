import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { ImportantDates } from "@/features/calendar/important-dates";
import { HomeAnnouncements } from "@/features/learning/home-sections";
import { getChildClasses, getChildSchedule, type Child } from "@/features/parents/queries";
import { OpenBills } from "@/features/payments/bill-parts";
import { getRecord } from "@/features/records/queries";
import { DayTimeline } from "@/features/schedule/day-timeline";
import { FULL_DATE, GPA, LONG_DAY, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { attendanceStanding } from "@/lib/academic/attendance";
import { addDays, atJakarta, jakartaDate } from "@/lib/academic/dates";
import { nextSession } from "@/lib/academic/session-time";

const LOOK_AHEAD_DAYS = 14;

/** Ringkasan for parents: what needs attention first, then the child's day. */
export async function ParentHome({ child, picker }: { child: Child; picker: React.ReactNode }) {
  const now = new Date();
  const today = jakartaDate(now);
  const isToday = (moment: string | null) => moment !== null && jakartaDate(new Date(moment)) === today;
  const t = await getTranslations("home");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();
  const locale = await getLocale();
  const entries = await getChildSchedule(
    child.id,
    atJakarta(today, "00:00"),
    atJakarta(addDays(today, LOOK_AHEAD_DAYS), "00:00"),
  );
  const todays = entries.filter((entry) => isToday(entry.startsAt) || isToday(entry.originalStartsAt));
  const upcoming = nextSession(
    entries.filter((entry) => !isToday(entry.startsAt)),
    now,
  );

  return (
    <div className="flex flex-col gap-8">
      {picker}
      <div>
        <h1 className="text-xl font-bold">{nav("summary.label")}</h1>
        <p className="text-muted-foreground">{format.dateTime(now, { weekday: "long", ...FULL_DATE })}</p>
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <ChildWarnings studentId={child.id} />
          <OpenBills studentId={child.id} path="/parent/payments" isAlways />
          <section className="flex min-w-0 flex-col gap-4">
            <h2 className="text-lg font-bold">{t("classesToday")}</h2>
            {todays.length > 0 ? (
              <DayTimeline role="parent" date={today} entries={todays} now={now.toISOString()} />
            ) : (
              <p className="text-muted-foreground">{t("noClasses")}</p>
            )}
          </section>
          <LatestGrades studentId={child.id} />
          <HomeAnnouncements />
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t("nextClass")}</h2>
            {upcoming ? (
              <div>
                <p className="font-medium">{localized(upcoming.course, locale)}</p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {format.dateTime(new Date(upcoming.startsAt), { ...LONG_DAY, ...TIME })}
                  <span className="block">{upcoming.mode === "online" ? t("online") : upcoming.room}</span>
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground">{t("noNextClass")}</p>
            )}
            <Button asChild variant="outline" className="self-start">
              <Link href="/parent/schedule">{t("openSchedule")}</Link>
            </Button>
          </section>
          <ImportantDates calendarHref="/parent/calendar" />
        </div>
      </div>
    </div>
  );
}

/** Classes with one absence left or none. Often nothing. */
async function ChildWarnings({ studentId }: { studentId: string }) {
  const warnings = (await getChildClasses(studentId))
    .map((item) => ({ item, standing: attendanceStanding(item.recorded) }))
    .filter(({ standing }) => standing.isWarning);
  if (warnings.length === 0) return null;
  const t = await getTranslations("attendance.standing");
  const parents = await getTranslations("parents");
  const learning = await getTranslations("learning");
  const locale = await getLocale();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("warnings")}</h2>
      <ul className="divide-y rounded-md border bg-surface">
        {warnings.map(({ item, standing }) => (
          <li key={item.id} className="p-4">
            <h3 className="font-medium">
              {learning("classLine", { code: localized(item.name, locale), section: item.section })}
            </h3>
            <p className="text-sm font-medium text-absent">
              {standing.canSitUas
                ? t("warning", { absences: standing.absences, left: standing.left })
                : parents("noUas")}
            </p>
          </li>
        ))}
      </ul>
      <Button asChild variant="outline" className="self-start">
        <Link href="/parent/attendance">{parents("openAttendance")}</Link>
      </Button>
    </section>
  );
}

/** The newest semester with published grades. */
async function LatestGrades({ studentId }: { studentId: string }) {
  const t = await getTranslations("parents");
  const grades = await getTranslations("grades");
  const names = await getTranslations("semester");
  const format = await getFormatter();
  const locale = await getLocale();
  const latest = (await getRecord(studentId))?.semesters.find(({ results }) => results.length > 0);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("latestGrades")}</h2>
      {latest ? (
        <>
          <p className="text-muted-foreground">
            {t("latestLine", {
              semester: names("name", { term: names(`terms.${latest.term}`), year: latest.year }),
              ips: latest.gpa === null ? "-" : format.number(latest.gpa, GPA),
            })}
          </p>
          <ul className="divide-y rounded-md border bg-surface">
            {latest.results.map((result) => (
              <li key={result.courseId} className="flex items-baseline justify-between gap-4 px-4 py-3">
                <span className="min-w-0">{localized(result.name, locale)}</span>
                <span className="font-bold">{result.letter}</span>
              </li>
            ))}
          </ul>
          <Button asChild variant="outline" className="self-start">
            <Link href="/parent/grades">{grades("open")}</Link>
          </Button>
        </>
      ) : (
        <p className="text-muted-foreground">{t("noGrades")}</p>
      )}
    </section>
  );
}
