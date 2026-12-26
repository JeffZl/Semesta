import { CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { ViewLinks } from "@/components/view-links";
import { getAppointments } from "@/features/consultations/queries";
import { FULL_DATE, LONG_DAY } from "@/i18n/formats";
import { addDays, atJakarta, isIsoDate, jakartaDate, mondayOf } from "@/lib/academic/dates";
import { teachingWeeks, weekNumber } from "@/lib/academic/semester";
import { cn } from "@/lib/utils";

import { DateRow } from "./date-row";
import { DeadlineList } from "./deadline-list";
import { getDeadlines } from "./deadlines";
import { DayTimeline } from "./day-timeline";
import { getActiveSemester, getSchedule, hasOwnSessions, withOwnStatus } from "./queries";
import type { ScheduleEntry, TimetableRole } from "./types";
import { WeekGrid } from "./week-grid";

export type ScheduleSearch = Promise<{ date?: string | string[]; view?: string | string[] }>;

const VIEWS = ["day", "week"] as const;

type Props = {
  role: TimetableRole;
  searchParams: ScheduleSearch;
  /** For parents: whose timetable it is, and where it comes from. */
  child?: {
    picker: React.ReactNode;
    getEntries: (from: Date, to: Date) => Promise<ScheduleEntry[]>;
    hasSessions: () => Promise<boolean>;
  };
};

/** Phones always show one day. Tablets and desktops start with the week and can switch. */
export async function SchedulePage({ role, searchParams, child }: Props) {
  const params = await searchParams;
  const now = new Date();
  const today = jakartaDate(now);
  const date = isIsoDate(params.date) ? params.date : today;
  const view = params.view === "day" ? "day" : "week";
  const monday = mondayOf(date);

  const t = await getTranslations("schedule");
  const format = await getFormatter();
  const [from, to] = [atJakarta(monday, "00:00"), atJakarta(addDays(monday, 7), "00:00")];
  const [entries, deadlines, appointments, semester, hasFile] = await Promise.all([
    (child?.getEntries ?? getSchedule)(from, to).then((found) => (role === "student" ? withOwnStatus(found) : found)),
    // Parents do not see assignments.
    role === "parent" ? [] : getDeadlines(role, from, to, now),
    // Nor what the student and the dosen wali talk about.
    role === "parent" ? [] : getAppointments(from, to),
    getActiveSemester(),
    (child?.hasSessions ?? hasOwnSessions)(),
  ]);

  const basePath = `/${role}/schedule`;
  const query = view === "day" ? "&view=day" : "";
  const href = (target: string, targetView: string = view) =>
    `${basePath}?date=${target}${targetView === "day" ? "&view=day" : ""}`;
  const busy = [
    ...new Set(
      [...entries.filter((entry) => !entry.isCancelled), ...appointments].map(({ startsAt }) =>
        jakartaDate(new Date(startsAt)),
      ),
    ),
  ];
  const week = semester ? weekNumber(semester.starts_on, monday) : 0;
  const isEmptyDay = ![
    ...entries.flatMap((entry) => [entry.startsAt, entry.originalStartsAt]),
    ...appointments.map(({ startsAt }) => startsAt),
  ].some((moment) => moment && jakartaDate(new Date(moment)) === date);

  const day = (
    <div className="flex flex-col gap-4">
      <DateRow monday={monday} selected={date} today={today} busy={busy} basePath={basePath} query={query} />
      <h2 className="text-lg font-bold">{format.dateTime(atJakarta(date, "12:00"), LONG_DAY)}</h2>
      {isEmptyDay ? <p className="text-muted-foreground">{t("emptyDay")}</p> : null}
      {isEmptyDay && date !== today ? null : (
        <DayTimeline role={role} date={date} entries={entries} appointments={appointments} now={now.toISOString()} />
      )}
      {role === "parent" ? null : (
        <DeadlineList role={role} deadlines={deadlines.filter(({ dueAt }) => jakartaDate(new Date(dueAt)) === date)} />
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {child?.picker}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-xl font-bold">{t("title")}</h1>
          <p className="text-muted-foreground">
            {format.dateTimeRange(atJakarta(monday, "12:00"), atJakarta(addDays(monday, 6), "12:00"), FULL_DATE)}
            {semester && week >= 1 && week <= teachingWeeks(semester.term) ? (
              <span className="block">{t("week", { week })}</span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ViewLinks
            label={t("view.label")}
            current={view}
            options={VIEWS.map((value) => ({ value, label: t(`view.${value}`), href: href(date, value) }))}
            className="hidden md:flex"
          />
          <Button asChild variant="outline" size="icon">
            <Link href={href(addDays(date, -7))} aria-label={t("previousWeek")} scroll={false}>
              <ChevronLeft aria-hidden />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={href(today)} scroll={false}>
              {t("today")}
            </Link>
          </Button>
          <Button asChild variant="outline" size="icon">
            <Link href={href(addDays(date, 7))} aria-label={t("nextWeek")} scroll={false}>
              <ChevronRight aria-hidden />
            </Link>
          </Button>
        </div>
      </div>

      <div className={cn(view === "week" && "md:hidden")}>{day}</div>
      {view === "week" ? (
        <div className="hidden flex-col gap-4 md:flex">
          {entries.length + appointments.length === 0 ? (
            <p className="text-muted-foreground">{t("emptyWeek")}</p>
          ) : null}
          <WeekGrid
            role={role}
            monday={monday}
            entries={entries}
            appointments={appointments}
            deadlines={deadlines}
            now={now.toISOString()}
          />
        </div>
      ) : null}
      {hasFile ? (
        <section className="flex flex-col gap-3 border-t pt-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-[60ch]">
            <h2 className="font-medium">{t("file.title")}</h2>
            <p className="text-sm text-muted-foreground">{t("file.hint")}</p>
          </div>
          <Button asChild variant="outline" className="self-start md:self-auto">
            <a href="/api/schedule" download>
              <CalendarPlus aria-hidden />
              {t("file.download")}
            </a>
          </Button>
        </section>
      ) : null}
    </div>
  );
}
