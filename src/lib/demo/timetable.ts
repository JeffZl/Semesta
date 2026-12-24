import type { Weekday } from "@/lib/academic/dates";

/** Four teaching blocks a day, each long enough for a class of up to 150 minutes. */
const SLOTS = ["07:30", "10:10", "13:00", "15:40"] as const;
export type Slot = 0 | 1 | 2 | 3;
type SchoolDay = 1 | 2 | 3 | 4 | 5;

const FRIDAY = 5;
const SLOT_OVER_FRIDAY_PRAYER: Slot = 1;
const MINUTES_PER_SKS = 50;
const LONGEST_CLASS = 150;

export type Placement = { weekday: Weekday; startTime: string; endTime: string; room: string };

type Request = {
  /** Groups of students who take this class, so they are never in two places at once. */
  audiences: readonly string[];
  lecturer: string;
  rooms: readonly string[];
  sks: number;
  fixed?: { weekday: SchoolDay; slot: Slot };
};

const addMinutes = (time: string, minutes: number) => {
  const [hours = 0, mins = 0] = time.split(":").map(Number);
  const total = hours * 60 + mins + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

/** Gives each class a weekly time and room where its lecturer, students, and room are all free. */
export function createTimetable() {
  const taken = new Set<string>();

  return function place({ audiences, lecturer, rooms, sks, fixed }: Request, order: readonly SchoolDay[]): Placement {
    const people = [...audiences.map((audience) => `audience:${audience}`), `lecturer:${lecturer}`];
    const options = fixed
      ? [fixed]
      : ([0, 2, 1, 3] as const).flatMap((slot) =>
          order
            .filter((weekday) => !(weekday === FRIDAY && slot === SLOT_OVER_FRIDAY_PRAYER))
            .map((weekday) => ({ weekday, slot })),
        );

    for (const { weekday, slot } of options) {
      const key = (who: string) => `${weekday}/${slot}/${who}`;
      if (people.some((person) => taken.has(key(person)))) continue;
      const room = rooms.find((name) => !taken.has(key(`room:${name}`)));
      if (!room) continue;

      for (const who of [...people, `room:${room}`]) taken.add(key(who));
      const startTime = SLOTS[slot];
      return {
        weekday,
        startTime,
        endTime: addMinutes(startTime, Math.min(sks * MINUTES_PER_SKS, LONGEST_CLASS)),
        room,
      };
    }
    throw new Error(`No free time for lecturer ${lecturer}`);
  };
}
