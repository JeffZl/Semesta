import { useFormatter, useTranslations } from "next-intl";

import { overlappingGroups } from "@/lib/schedule/clusters";
import { visibleHours } from "@/lib/schedule/layout";
import { cn } from "@/lib/utils";

import { weekdayDate } from "./meeting-time";
import type { OfferedClass } from "./types";

const HOUR_HEIGHT = 36;
const FRIDAY = 5;
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** The chosen classes in one week. Hidden from screen readers, because the list next to it says the same. */
export function MiniWeekGrid({ classes }: { classes: readonly OfferedClass[] }) {
  const t = useTranslations("krs");
  const format = useFormatter();
  const blocks = classes.flatMap(({ code, section, meetings }) =>
    meetings.map(({ weekday, startTime, endTime }) => ({
      name: `${code} ${section}`,
      weekday,
      start: minutes(startTime),
      end: minutes(endTime),
    })),
  );
  const days = [1, 2, 3, 4, 5, 6, 7].filter((day) => day <= FRIDAY || blocks.some(({ weekday }) => weekday === day));
  const { from, to } = visibleHours(blocks);
  const hours = Array.from({ length: to - from }, (_, index) => from + index);
  const top = (value: number) => ((value - from * 60) / 60) * HOUR_HEIGHT;

  return (
    <div
      aria-hidden
      data-slot="mini-week-grid"
      className="grid rounded-md border bg-surface text-xs"
      style={{ gridTemplateColumns: `2rem repeat(${days.length}, minmax(0, 1fr))` }}
    >
      <div className="border-b" />
      {days.map((day) => (
        <p key={day} className="border-b border-l py-1 text-center text-muted-foreground">
          {format.dateTime(weekdayDate(day), { weekday: "short" })}
        </p>
      ))}
      <div className="relative" style={{ height: hours.length * HOUR_HEIGHT }}>
        {hours.map((hour) => (
          <span
            key={hour}
            className="absolute right-1 text-muted-foreground tabular-nums"
            style={{ top: top(hour * 60) + 2 }}
          >
            {String(hour).padStart(2, "0")}
          </span>
        ))}
      </div>
      {days.map((day) => (
        <div key={day} className="relative border-l">
          {hours.slice(1).map((hour) => (
            <div key={hour} className="absolute inset-x-0 border-t" style={{ top: top(hour * 60) }} />
          ))}
          {overlappingGroups(blocks.filter(({ weekday }) => weekday === day)).map(({ start, end, items }) => (
            <div
              key={start}
              className={cn(
                "absolute inset-x-0.5 flex flex-col overflow-hidden rounded-cell border bg-background p-1 font-medium",
                items.length > 1 && "border-absent text-absent",
              )}
              style={{ top: top(start) + 1, height: top(end) - top(start) - 2 }}
            >
              {items.length > 1 ? <span className="font-bold">{t("clashLabel")}</span> : null}
              {items.map(({ name }) => (
                <span key={name}>{name}</span>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
