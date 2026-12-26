import type { Weekday } from "@/lib/academic/dates";

/** Four teaching blocks a day, each long enough for a class of up to 150 minutes. */
const SLOTS = ["07:30", "10:10", "13:00", "15:40"] as const;
export type Slot = 0 | 1 | 2 | 3;
type SchoolDay = 1 | 2 | 3 | 4 | 5;

const FRIDAY = 5;
const SLOT_OVER_FRIDAY_PRAYER: Slot = 1;
const MINUTES_PER_SKS = 50;
const LONGEST_CLASS = 150;

export type Placement = { weekdays: readonly Weekday[]; startTime: string; endTime: string; room: string };

type Request = {
  /** Groups of students who take this class, so they are never in two places at once. */
  audiences: readonly string[];
  lecturer: string;
  rooms: readonly string[];
  sks: number;
  fixed?: { weekday: SchoolDay; slot: Slot };
  /** At the same time on a second day, two days apart. For a semester antara. */
  isTwice?: boolean;
};

const secondDay = (weekday: SchoolDay) => (weekday <= 3 ? weekday + 2 : weekday - 2) as SchoolDay;

const addMinutes = (time: string, minutes: number) => {
  const [hours = 0, mins = 0] = time.split(":").map(Number);
  const total = hours * 60 + mins + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

/** Gives each class its weekly time and room where its lecturer, students, and room are all free. */
export function createTimetable() {
  const taken = new Set<string>();

  return function place(
    { audiences, lecturer, rooms, sks, fixed, isTwice }: Request,
    order: readonly SchoolDay[],
  ): Placement {
    const people = [...audiences.map((audience) => `audience:${audience}`), `lecturer:${lecturer}`];
    const daysOf = (weekday: SchoolDay) =>
      (isTwice ? [weekday, secondDay(weekday)] : [weekday]).toSorted((a, b) => a - b);
    const options = fixed
      ? [fixed]
      : ([0, 2, 1, 3] as const).flatMap((slot) =>
          order
            .filter((weekday) => !(daysOf(weekday).includes(FRIDAY) && slot === SLOT_OVER_FRIDAY_PRAYER))
            .map((weekday) => ({ weekday, slot })),
        );

    for (const { weekday, slot } of options) {
      const weekdays = daysOf(weekday);
      const keys = (who: string) => weekdays.map((day) => `${day}/${slot}/${who}`);
      const isTaken = (who: string) => keys(who).some((key) => taken.has(key));
      if (people.some(isTaken)) continue;
      const room = rooms.find((name) => !isTaken(`room:${name}`));
      if (!room) continue;

      for (const key of [...people, `room:${room}`].flatMap(keys)) taken.add(key);
      const startTime = SLOTS[slot];
      return {
        weekdays,
        startTime,
        endTime: addMinutes(startTime, Math.min(sks * MINUTES_PER_SKS, LONGEST_CLASS)),
        room,
      };
    }
    throw new Error(`No free time for lecturer ${lecturer}`);
  };
}
