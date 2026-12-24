import type { DateTimeFormatOptions } from "next-intl";

/** A 24-hour clock in every language, as on a printed timetable. */
export const TIME: DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
export const SHORT_DAY: DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };
export const LONG_DAY: DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };
export const FULL_DATE: DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };
