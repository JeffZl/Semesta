import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { LinkSelect } from "@/components/link-select";
import { Button } from "@/components/ui/button";
import { ViewLinks } from "@/components/view-links";
import { calendarPhase } from "@/lib/academic/calendar";
import { atJakarta, daysBetween, jakartaDate } from "@/lib/academic/dates";
import { addMonths, isIsoMonth, lastDayOf, monthOf } from "@/lib/schedule/month";
import type { Role } from "@/lib/auth/roles";

import { CalendarEntry } from "./calendar-entry";
import { ImportantDates } from "./important-dates";
import { MonthGrid } from "./month-grid";
import { getCalendarItems, getSemesters, type CalendarItem } from "./queries";

export type CalendarSearch = Promise<Record<string, string | string[] | undefined>>;

type Props = {
  role: Role;
  searchParams: CalendarSearch;
  /** Admins get a button to add an item, and one next to each item. */
  addButton?: (semesterId: string) => React.ReactNode;
  itemButton?: (item: CalendarItem) => React.ReactNode;
};

export async function CalendarPage({ role, searchParams, addButton, itemButton }: Props) {
  const params = await searchParams;
  const t = await getTranslations("calendar");
  const nav = await getTranslations("nav.items");
  const names = await getTranslations("semester");
  const format = await getFormatter();
  const today = jakartaDate(new Date());

  const [semesters, allItems] = await Promise.all([getSemesters(), getCalendarItems()]);
  const semester =
    semesters.find(({ id }) => id === params.semester) ?? semesters.find(({ isActive }) => isActive) ?? semesters[0];
  const title = <h1 className="text-xl font-bold">{nav("calendar.label")}</h1>;
  if (!semester) {
    return (
      <div className="flex flex-col gap-6">
        {title}
        <p className="text-muted-foreground">{t("noSemesters")}</p>
      </div>
    );
  }

  const items = allItems.filter(({ semesterId }) => semesterId === semester.id);
  const view = params.view === "list" ? "list" : "month";
  const firstMonth = monthOf(items[0]?.startsOn ?? semester.startsOn);
  const lastMonth = items.reduce((last, { endsOn }) => (monthOf(endsOn) > last ? monthOf(endsOn) : last), firstMonth);
  const clamp = (value: string) => (value < firstMonth ? firstMonth : value > lastMonth ? lastMonth : value);
  const isCurrent = firstMonth <= monthOf(today) && monthOf(today) <= lastMonth;
  const month = clamp(
    isIsoMonth(params.month) ? params.month : isCurrent ? monthOf(today) : monthOf(semester.startsOn),
  );

  const href = (change: { semester?: string; view?: string; month?: string }) => {
    const next = { semester: semester.id, view, month: view === "month" ? month : undefined, ...change };
    const query = new URLSearchParams(
      Object.entries(next).filter((pair): pair is [string, string] => Boolean(pair[1])),
    );
    return `/${role}/calendar?${query}`;
  };
  const shown =
    view === "list"
      ? items
      : items.filter(({ startsOn, endsOn }) => startsOn <= lastDayOf(month) && endsOn >= `${month}-01`);
  const note = (item: CalendarItem) => {
    const phase = calendarPhase(item, today);
    if (phase === "past") return null;
    return phase === "current" ? t("happeningNow") : t("daysLeft", { days: daysBetween(today, item.startsOn) });
  };

  return (
    <div className="flex flex-col gap-6">
      {title}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="lg:order-last">
          <ImportantDates />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <div className="w-full md:w-72">
              <LinkSelect
                label={t("pickSemester")}
                value={semester.id}
                options={semesters.map((option) => ({
                  value: option.id,
                  label: names("name", { term: names(`terms.${option.term}`), year: option.academicYear }),
                  href: href({ semester: option.id, month: undefined }),
                }))}
              />
            </div>
            <ViewLinks
              label={t("view.label")}
              current={view}
              options={[
                { value: "month", label: t("view.month"), href: href({ view: "month" }) },
                { value: "list", label: t("view.list"), href: href({ view: "list", month: undefined }) },
              ]}
            />
            <Button asChild variant="outline">
              <a href={`/api/calendar/${semester.id}`} download>
                <Download aria-hidden />
                {t("download")}
              </a>
            </Button>
            {addButton?.(semester.id)}
          </div>

          {view === "month" ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <MonthLink
                  href={href({ month: addMonths(month, -1) })}
                  isOff={month <= firstMonth}
                  label={t("previous")}
                >
                  <ChevronLeft aria-hidden />
                </MonthLink>
                <h2 className="text-lg font-bold">
                  {format.dateTime(atJakarta(`${month}-01`, "12:00"), { month: "long", year: "numeric" })}
                </h2>
                <MonthLink href={href({ month: addMonths(month, 1) })} isOff={month >= lastMonth} label={t("next")}>
                  <ChevronRight aria-hidden />
                </MonthLink>
              </div>
              <MonthGrid month={month} today={today} items={shown} />
            </>
          ) : null}

          {shown.length === 0 ? (
            <p className="text-muted-foreground">{t(view === "list" ? "empty" : "emptyMonth")}</p>
          ) : (
            <ul aria-label={nav("calendar.label")} className="divide-y rounded-md border bg-surface">
              {shown.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 p-4">
                  <CalendarEntry item={item} note={note(item)} isMuted={calendarPhase(item, today) === "past"} />
                  {itemButton?.(item)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

type MonthLinkProps = { href: string; isOff: boolean; label: string; children: React.ReactNode };

function MonthLink({ href, isOff, label, children }: MonthLinkProps) {
  if (isOff) {
    return (
      <Button variant="outline" size="icon" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="icon">
      <Link href={href} scroll={false} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}
