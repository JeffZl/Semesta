import type { CalendarSpan } from "@/lib/academic/calendar";
import { addDays, daysBetween, mondayOf, type IsoDate } from "@/lib/academic/dates";

/** A month without a day, such as "2026-12". */
export type IsoMonth = string;

export const monthOf = (date: IsoDate): IsoMonth => date.slice(0, 7);
export const isIsoMonth = (value: unknown): value is IsoMonth =>
  typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export function addMonths(month: IsoMonth, count: number): IsoMonth {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + count;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export const lastDayOf = (month: IsoMonth): IsoDate => addDays(`${addMonths(month, 1)}-01`, -1);

/** The weeks that touch a month, each from Monday to Sunday. */
export function monthWeeks(month: IsoMonth): IsoDate[][] {
  const last = lastDayOf(month);
  const weeks: IsoDate[][] = [];
  for (let monday = mondayOf(`${month}-01`); monday <= last; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(monday, index)));
  }
  return weeks;
}

export type Segment<T> = { item: T; column: number; span: number };

/** The part of each item that falls in one week. Columns count from 1. */
export function weekSegments<T extends CalendarSpan>(items: readonly T[], week: readonly IsoDate[]): Segment<T>[] {
  const [monday, sunday] = [week[0]!, week.at(-1)!];
  return items
    .filter((item) => item.startsOn <= sunday && item.endsOn >= monday)
    .map((item) => {
      const from = item.startsOn > monday ? item.startsOn : monday;
      const to = item.endsOn < sunday ? item.endsOn : sunday;
      return { item, column: daysBetween(monday, from) + 1, span: daysBetween(from, to) + 1 };
    });
}
