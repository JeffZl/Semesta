import type { DateTimeFormatOptions, NumberFormatOptions } from "next-intl";

/** A 24-hour clock in every language, as on a printed timetable. */
export const TIME: DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
export const SHORT_DAY: DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };
export const LONG_DAY: DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };
/** Whole rupiah, such as Rp 1.500.000. */
export const RUPIAH: NumberFormatOptions = {
  style: "currency",
  currency: "IDR",
  currencyDisplay: "narrowSymbol",
  maximumFractionDigits: 0,
};
export const GPA: NumberFormatOptions = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
export const FULL_DATE: DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };
/** For narrow table columns, such as 8 Des 2026. */
export const SHORT_DATE: DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
