/** A calendar day without a time, such as "2026-12-24". */
export type IsoDate = string;

/** 1 is Monday and 7 is Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Jakarta is always seven hours ahead of UTC. It has no daylight saving time. */
const JAKARTA_OFFSET = "+07:00";
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const asUtc = (date: IsoDate) => new Date(`${date}T00:00:00Z`).getTime();
const fromUtc = (time: number): IsoDate => new Date(time).toISOString().slice(0, 10);

/** The day it is in Jakarta at this moment. */
export const jakartaDate = (instant: Date): IsoDate => fromUtc(instant.getTime() + JAKARTA_OFFSET_MS);

/** The moment a clock in Jakarta shows this day and time, such as "13:00". */
export const atJakarta = (date: IsoDate, time: string): Date => new Date(`${date}T${time}:00${JAKARTA_OFFSET}`);

export const addDays = (date: IsoDate, days: number): IsoDate => fromUtc(asUtc(date) + days * DAY_MS);

/** Whole days from one date to another. Negative when `to` is earlier. */
export const daysBetween = (from: IsoDate, to: IsoDate): number => Math.round((asUtc(to) - asUtc(from)) / DAY_MS);

export const weekdayOf = (date: IsoDate): Weekday => (((new Date(asUtc(date)).getUTCDay() + 6) % 7) + 1) as Weekday;

export const mondayOf = (date: IsoDate): IsoDate => addDays(date, 1 - weekdayOf(date));

export const isWeekend = (date: IsoDate): boolean => weekdayOf(date) > 5;

/** Minutes since midnight on a clock in Jakarta. */
export const jakartaMinutes = (instant: Date): number =>
  Math.floor(((instant.getTime() + JAKARTA_OFFSET_MS) % DAY_MS) / 60_000);

/** The time on a clock in Jakarta, such as "13:05". */
export function jakartaClock(instant: Date): string {
  const minutes = jakartaMinutes(instant);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export const isIsoDate = (value: unknown): value is IsoDate =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(asUtc(value)) &&
  fromUtc(asUtc(value)) === value;
