import { daysBetween, type IsoDate } from "./dates";

export type CalendarSpan = { startsOn: IsoDate; endsOn: IsoDate };
export type CalendarPhase = "past" | "current" | "upcoming";

export function calendarPhase({ startsOn, endsOn }: CalendarSpan, today: IsoDate): CalendarPhase {
  if (today < startsOn) return "upcoming";
  return today > endsOn ? "past" : "current";
}

/**
 * What is happening today, and the next date to count down to. A holiday shows while it lasts, but
 * nobody has to prepare for it, so it is never the next important date.
 */
export function importantDates<T extends CalendarSpan & { kind: string }>(items: readonly T[], today: IsoDate) {
  const sorted = [...items].sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const next = sorted.find((item) => item.kind !== "holiday" && calendarPhase(item, today) === "upcoming");
  return {
    current: sorted.filter((item) => calendarPhase(item, today) === "current"),
    next: next ? { item: next, daysLeft: daysBetween(today, next.startsOn) } : null,
  };
}
