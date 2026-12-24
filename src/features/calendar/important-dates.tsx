import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { importantDates } from "@/lib/academic/calendar";
import { jakartaDate } from "@/lib/academic/dates";

import { CalendarEntry } from "./calendar-entry";
import { getCalendarItems } from "./queries";

/** What is happening now, and how long until the next important date. */
export async function ImportantDates({ calendarHref }: { calendarHref?: string }) {
  const t = await getTranslations("calendar");
  const { current, next } = importantDates(await getCalendarItems(), jakartaDate(new Date()));

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-bold">{t("important")}</h2>
      {current.length === 0 && !next ? <p className="text-muted-foreground">{t("nothingAhead")}</p> : null}
      <ul className="flex flex-col gap-4 empty:hidden">
        {next ? (
          <li>
            <CalendarEntry item={next.item} note={t("daysLeft", { days: next.daysLeft })} />
          </li>
        ) : null}
        {current.map((item) => (
          <li key={item.id}>
            <CalendarEntry item={item} note={t("happeningNow")} />
          </li>
        ))}
      </ul>
      {calendarHref ? (
        <Button asChild variant="outline" className="self-start">
          <Link href={calendarHref}>{t("open")}</Link>
        </Button>
      ) : null}
    </section>
  );
}
