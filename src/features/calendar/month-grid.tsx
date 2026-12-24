import { useFormatter, useLocale } from "next-intl";

import { localized } from "@/i18n/localized";
import { atJakarta, type IsoDate } from "@/lib/academic/dates";
import { monthOf, monthWeeks, weekSegments, type IsoMonth } from "@/lib/schedule/month";
import { cn } from "@/lib/utils";

import { KINDS } from "./kinds";
import type { CalendarItem } from "./queries";

type Props = { month: IsoMonth; today: IsoDate; items: readonly CalendarItem[] };

/**
 * The month at a glance. The list below it has the same items in words, so screen readers skip this.
 * On phones the bars have no text, because it would not fit.
 */
export function MonthGrid({ month, today, items }: Props) {
  const format = useFormatter();
  const locale = useLocale();
  const weeks = monthWeeks(month);

  return (
    <div aria-hidden className="overflow-hidden rounded-md border bg-surface">
      <div className="grid grid-cols-7">
        {weeks[0]!.map((day) => (
          <span key={day} className="py-2 text-center text-xs text-muted-foreground">
            {format.dateTime(atJakarta(day, "12:00"), { weekday: "short" })}
          </span>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0]} className="relative border-t">
          <div className="absolute inset-0 grid grid-cols-7">
            {week.map((day) => (
              <span key={day} className={cn("border-l first:border-l-0", monthOf(day) !== month && "bg-background")} />
            ))}
          </div>
          <div className="relative grid min-h-16 grid-flow-row-dense auto-rows-min grid-cols-7 gap-y-1 pb-2 md:min-h-24">
            {week.map((day, index) => (
              <span
                key={day}
                style={{ gridColumn: index + 1, gridRow: 1 }}
                className={cn(
                  "m-1 flex size-7 items-center justify-center justify-self-center rounded-md text-sm tabular-nums md:justify-self-start",
                  monthOf(day) !== month && "text-muted-foreground",
                  day === today && "bg-foreground font-bold text-background",
                )}
              >
                {format.dateTime(atJakarta(day, "12:00"), { day: "numeric" }).replace(/\D/g, "")}
              </span>
            ))}
            {weekSegments(items, week).map(({ item, column, span }) => (
              <span
                key={item.id}
                style={{ gridColumn: `${column} / span ${span}` }}
                className={cn(
                  "mx-0.5 h-2 truncate rounded-cell text-xs leading-6 md:h-6 md:px-1.5",
                  KINDS[item.kind].bar,
                )}
              >
                <span className="max-md:hidden">{localized(item.title, locale)}</span>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
