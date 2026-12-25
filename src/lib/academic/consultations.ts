import { atJakarta, jakartaDate, type IsoDate } from "./dates";

/** The database accepts the same lengths and the same number of slots in a row. */
export const SLOT_MINUTES = [15, 20, 30, 45, 60] as const;
export type SlotMinutes = (typeof SLOT_MINUTES)[number];
export const MAX_SLOTS = 8;

/** The start and end of every slot in a row. Null when they do not fit on this day. */
export function slotTimes(date: IsoDate, startTime: string, minutes: number, count: number) {
  const first = atJakarta(date, startTime).getTime();
  if (Number.isNaN(first) || count < 1) return null;
  const slots = Array.from({ length: count }, (_, index) => ({
    startsAt: new Date(first + index * minutes * 60_000),
    endsAt: new Date(first + (index + 1) * minutes * 60_000),
  }));
  // Ending at midnight is still the same day.
  const isSameDay = jakartaDate(new Date(slots.at(-1)!.endsAt.getTime() - 1)) === date;
  return isSameDay ? slots : null;
}

type Slot = { startsAt: string; endsAt: string; isBooked: boolean; cancelledAt: string | null };

/** Upcoming until it is over. A free slot is only worth showing before it starts. */
export function splitSlots<T extends Slot>(slots: readonly T[], now: Date): { upcoming: T[]; past: T[] } {
  const isAhead = (slot: T) =>
    slot.cancelledAt === null && Date.parse(slot.isBooked ? slot.endsAt : slot.startsAt) > now.getTime();
  return {
    upcoming: slots.filter(isAhead).toSorted((a, b) => a.startsAt.localeCompare(b.startsAt)),
    past: slots
      .filter((slot) => slot.isBooked && !isAhead(slot))
      .toSorted((a, b) => b.startsAt.localeCompare(a.startsAt)),
  };
}

/** Slots of the same day together, in the order they come in. */
export function byDay<T extends { startsAt: string }>(slots: readonly T[]): { date: IsoDate; slots: T[] }[] {
  const days = new Map<IsoDate, T[]>();
  for (const slot of slots) {
    const date = jakartaDate(new Date(slot.startsAt));
    days.set(date, [...(days.get(date) ?? []), slot]);
  }
  return [...days].map(([date, own]) => ({ date, slots: own }));
}
