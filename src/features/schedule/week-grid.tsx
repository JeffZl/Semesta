"use client";

import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { addDays, atJakarta, isWeekend, jakartaDate, jakartaMinutes, type IsoDate } from "@/lib/academic/dates";
import { sessionPhase } from "@/lib/academic/session-time";
import { placeSideBySide, visibleHours } from "@/lib/schedule/layout";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

import { useMoment } from "./session-labels";
import type { ScheduleEntry, TimetableRole } from "./types";

const HOUR_HEIGHT = 60;

type Props = { role: TimetableRole; monday: IsoDate; entries: readonly ScheduleEntry[]; now: string };

/** The whole week with a time axis, for tablets and desktops. Weekend days appear only when needed. */
export function WeekGrid({ role, monday, entries, now: initialNow }: Props) {
  const t = useTranslations("schedule");
  const format = useFormatter();
  const now = useNow(initialNow);
  const today = jakartaDate(now);

  const blocks = entries.flatMap((entry) => {
    const length = (Date.parse(entry.endsAt) - Date.parse(entry.startsAt)) / 60_000;
    const place = (moment: string, isHere: boolean) => {
      const start = jakartaMinutes(new Date(moment));
      return { entry, isHere, date: jakartaDate(new Date(moment)), start, end: start + length };
    };
    return entry.originalStartsAt
      ? [place(entry.startsAt, true), place(entry.originalStartsAt, false)]
      : [place(entry.startsAt, true)];
  });
  const week = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const inWeek = blocks.filter(({ date }) => week.includes(date));
  const days = week.filter((day) => !isWeekend(day) || day === today || inWeek.some(({ date }) => date === day));
  const { from, to } = visibleHours(inWeek);
  const hours = Array.from({ length: to - from }, (_, index) => from + index);
  const top = (minutes: number) => ((minutes - from * 60) / 60) * HOUR_HEIGHT;
  const nowMinutes = jakartaMinutes(now);
  const isNowVisible = nowMinutes >= from * 60 && nowMinutes < to * 60;

  return (
    <div className="rounded-md border bg-surface">
      <div className="grid" style={{ gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))` }}>
        <div className="border-b" />
        {days.map((day) => (
          <h2
            key={day}
            className={cn(
              "border-b border-l px-1 py-2 text-center text-sm",
              day === today ? "font-bold" : "font-normal text-muted-foreground",
            )}
          >
            <span className="block">{format.dateTime(atJakarta(day, "12:00"), { weekday: "short" })}</span>
            <span className="block tabular-nums">
              {format.dateTime(atJakarta(day, "12:00"), { day: "numeric", month: "short" })}
            </span>
            {day === today ? <span className="sr-only">{t("today")}</span> : null}
          </h2>
        ))}

        <div aria-hidden className="relative" style={{ height: hours.length * HOUR_HEIGHT }}>
          {hours.map((hour) => (
            <span
              key={hour}
              className="absolute right-2 text-xs text-muted-foreground tabular-nums"
              style={{ top: top(hour * 60) + 2 }}
            >
              {String(hour).padStart(2, "0")}
            </span>
          ))}
          {days.includes(today) && isNowVisible ? (
            <span
              className="absolute right-0 left-0 -translate-y-1/2 bg-surface pr-1 text-right text-xs font-bold tabular-nums"
              style={{ top: top(nowMinutes) }}
            >
              {format.dateTime(now, TIME)}
            </span>
          ) : null}
        </div>
        {days.map((day) => (
          <ul key={day} className="relative border-l">
            {hours.slice(1).map((hour) => (
              <li key={hour} aria-hidden className="absolute inset-x-0 border-t" style={{ top: top(hour * 60) }} />
            ))}
            {day === today && isNowVisible ? (
              <li
                aria-hidden
                className="pointer-events-none absolute inset-x-0 h-0.5 bg-foreground"
                style={{ top: top(nowMinutes) }}
              />
            ) : null}
            {placeSideBySide(inWeek.filter(({ date }) => date === day)).map(
              ({ entry, isHere, start, end, lane, lanes }) => (
                <li
                  key={`${entry.id}-${isHere}`}
                  className="absolute p-0.5"
                  style={{
                    top: top(start),
                    height: Math.max(44, top(Math.min(end, 24 * 60)) - top(start)),
                    left: `${(lane / lanes) * 100}%`,
                    width: `${100 / lanes}%`,
                  }}
                >
                  <GridBlock role={role} entry={entry} isHere={isHere} now={now} />
                </li>
              ),
            )}
          </ul>
        ))}
      </div>
    </div>
  );
}

function GridBlock({
  role,
  entry,
  isHere,
  now,
}: {
  role: TimetableRole;
  entry: ScheduleEntry;
  isHere: boolean;
  now: Date;
}) {
  const t = useTranslations("schedule");
  const status = useTranslations("status.session");
  const format = useFormatter();
  const locale = useLocale();
  const moment = useMoment();
  const phase = sessionPhase(entry, now);
  const isLive = isHere && phase === "live";
  const isOff = !isHere || entry.isCancelled;

  const label = !isHere
    ? t("movedTo", { time: moment(entry.startsAt) })
    : entry.isCancelled
      ? status("cancelled")
      : isLive
        ? status("live")
        : entry.originalStartsAt
          ? status("rescheduled")
          : null;

  const className = cn(
    "flex size-full flex-col gap-0.5 overflow-hidden rounded-md border p-1.5 text-xs [overflow-wrap:anywhere]",
    isLive && "border-live bg-live text-live-foreground",
    isOff ? "border-dashed border-muted-foreground bg-surface text-muted-foreground" : !isLive && "bg-background",
    phase === "over" && isHere && "text-muted-foreground",
  );
  const content = (
    <>
      <span className="tabular-nums">
        {format.dateTime(new Date(isHere ? entry.startsAt : entry.originalStartsAt!), TIME)}
      </span>
      <span className={cn("font-bold", isOff && "line-through")}>{localized(entry.course, locale)}</span>
      {label ? <span className={cn("font-medium", !isLive && !isOff && "text-excused")}>{label}</span> : null}
      {entry.type === "lecture" ? null : <span className="font-medium">{t(`type.${entry.type}`)}</span>}
      {isOff ? null : <span>{entry.mode === "online" ? t("online") : entry.room}</span>}
    </>
  );
  return role === "parent" ? (
    <div className={className}>{content}</div>
  ) : (
    <Link href={`/${role}/schedule/${entry.id}`} className={cn(className, "hover:border-foreground")}>
      {content}
    </Link>
  );
}
