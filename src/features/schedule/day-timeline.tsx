"use client";

import { ArrowRight, MapPin, Video } from "lucide-react";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { jakartaDate, type IsoDate } from "@/lib/academic/dates";
import { nextSession } from "@/lib/academic/session-time";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

import { AttendanceLink } from "@/features/attendance/attendance-link";
import { JoinButton } from "./join-button";
import { SessionLabels, useMoment } from "./session-labels";
import type { Appointment, ScheduleEntry, TimetableRole } from "./types";

type Props = {
  role: TimetableRole;
  date: IsoDate;
  entries: readonly ScheduleEntry[];
  appointments?: readonly Appointment[];
  now: string;
  /** Makes the running or next session the largest item, for Hari Ini. */
  highlightNext?: boolean;
};

/** One day from top to bottom, with a line that shows the current time. */
export function DayTimeline(props: Props) {
  const { role, date, entries, appointments = [], now: initialNow, highlightNext = false } = props;
  const t = useTranslations("schedule");
  const format = useFormatter();
  const now = useNow(initialNow);
  const isToday = jakartaDate(now) === date;

  const items = entries
    .map((entry) => {
      const isHere = jakartaDate(new Date(entry.startsAt)) === date;
      return { entry, isHere, time: isHere ? entry.startsAt : (entry.originalStartsAt ?? entry.startsAt) };
    })
    .filter(({ isHere, time }) => isHere || jakartaDate(new Date(time)) === date)
    .sort((a, b) => a.time.localeCompare(b.time));
  const next = highlightNext
    ? nextSession(
        items.filter(({ isHere }) => isHere).map(({ entry }) => entry),
        now,
      )
    : undefined;
  const rows = [
    ...items.map((item) => ({
      time: item.time,
      node: (
        <TimelineItem
          key={`${item.entry.id}-${item.isHere}`}
          {...item}
          role={role}
          now={now}
          isNext={item.entry === next}
        />
      ),
    })),
    ...appointments
      .filter(({ startsAt }) => jakartaDate(new Date(startsAt)) === date)
      .map((appointment) => ({
        time: appointment.startsAt,
        node: <AppointmentItem key={appointment.id} role={role} appointment={appointment} now={now} />,
      })),
  ].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const nowIndex = rows.filter(({ time }) => Date.parse(time) <= now.getTime()).length;

  const nowLine = isToday ? (
    <li key="now" className="flex items-center gap-3 text-sm font-bold">
      <span className="w-12 shrink-0 tabular-nums">{format.dateTime(now, TIME)}</span>
      <span className="h-0.5 flex-1 bg-foreground" />
      <span className="sr-only">{t("now")}</span>
    </li>
  ) : null;

  return (
    <ol className="flex flex-col gap-4">
      {rows.slice(0, nowIndex).map(({ node }) => node)}
      {nowLine}
      {rows.slice(nowIndex).map(({ node }) => node)}
    </ol>
  );
}

function AppointmentItem({ role, appointment, now }: { role: TimetableRole; appointment: Appointment; now: Date }) {
  const t = useTranslations("schedule");
  const format = useFormatter();
  const isOver = now.getTime() >= Date.parse(appointment.endsAt);
  return (
    <li className="flex gap-3">
      <div className="w-12 shrink-0 pt-3 text-sm tabular-nums">
        <span className="font-medium">{format.dateTime(new Date(appointment.startsAt), TIME)}</span>
        <span className="block text-muted-foreground">{format.dateTime(new Date(appointment.endsAt), TIME)}</span>
      </div>
      <article className="flex min-w-0 flex-1 flex-col gap-3 rounded-md border bg-surface p-3">
        <div className="flex flex-col">
          <h3 className={cn("font-medium", isOver && "text-muted-foreground")}>
            <Link
              href={`/${role}/consultations`}
              className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
            >
              {t("consultation.with", { name: appointment.person })}
            </Link>
          </h3>
          <p className="text-sm [overflow-wrap:anywhere] text-muted-foreground">{appointment.topic}</p>
        </div>
        <p className="flex items-center gap-2">
          {appointment.mode === "online" ? (
            <Video aria-hidden className="size-5 shrink-0" />
          ) : (
            <MapPin aria-hidden className="size-5 shrink-0" />
          )}
          {appointment.mode === "online" ? t("online") : appointment.room}
        </p>
        <div className="empty:hidden">
          <JoinButton entry={{ ...appointment, isCancelled: false }} now={now} />
        </div>
      </article>
    </li>
  );
}

type ItemProps = {
  entry: ScheduleEntry;
  isHere: boolean;
  time: string;
  role: TimetableRole;
  now: Date;
  isNext: boolean;
};

function TimelineItem({ entry, isHere, time, role, now, isNext }: ItemProps) {
  const t = useTranslations("schedule");
  const format = useFormatter();
  const locale = useLocale();
  const moment = useMoment();
  const isOver = isHere && !entry.isCancelled && now.getTime() >= Date.parse(entry.endsAt);
  const title = localized(entry.course, locale);

  return (
    <li className="flex gap-3">
      <div className="w-12 shrink-0 pt-3 text-sm tabular-nums">
        <span className="font-medium">{format.dateTime(new Date(time), TIME)}</span>
        {isHere ? (
          <span className="block text-muted-foreground">{format.dateTime(new Date(entry.endsAt), TIME)}</span>
        ) : null}
      </div>
      <article
        className={cn(
          "flex min-w-0 flex-1 flex-col gap-3 rounded-md border p-3",
          isHere ? "bg-surface" : "border-dashed",
          isNext && "border-foreground p-4 md:p-6",
        )}
      >
        <div className="flex flex-col">
          <h3 className={cn(isNext ? "text-lg font-bold" : "font-medium", isOver && "text-muted-foreground")}>
            {role === "parent" ? (
              <span className={cn((entry.isCancelled || !isHere) && "line-through")}>{title}</span>
            ) : (
              <Link
                href={`/${role}/schedule/${entry.id}`}
                className={cn(
                  "inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline",
                  (entry.isCancelled || !isHere) && "line-through",
                )}
              >
                {title}
              </Link>
            )}
          </h3>
          <p className="text-sm text-muted-foreground">
            {t("classLine", {
              section: entry.section,
              session:
                entry.type === "lecture" ? t("sessionNumber", { number: entry.number }) : t(`type.${entry.type}`),
            })}
            {role !== "lecturer" ? <span className="block">{entry.lecturerName}</span> : null}
          </p>
        </div>
        {isHere ? (
          <>
            {entry.isCancelled ? null : (
              <p className={cn("flex items-center gap-2", isNext && "text-lg")}>
                {entry.mode === "online" ? (
                  <Video aria-hidden className="size-5 shrink-0" />
                ) : (
                  <MapPin aria-hidden className="size-5 shrink-0" />
                )}
                {entry.mode === "online" ? t("online") : entry.room}
              </p>
            )}
            <SessionLabels entry={entry} now={now} />
            <div className="empty:hidden">
              <JoinButton entry={entry} now={now} isMain={isNext} />
              <AttendanceLink entry={entry} role={role} now={now} />
            </div>
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm">
            <ArrowRight aria-hidden className="size-4 shrink-0" />
            {t("movedTo", { time: moment(entry.startsAt) })}
          </p>
        )}
      </article>
    </li>
  );
}
