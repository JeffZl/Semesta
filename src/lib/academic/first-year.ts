import { isCheckInOpen, type EventTimes } from "./events";

/** What someone who came to every day of the PKKMB gets. The database has the same number. */
export const ORIENTATION_POINTS = 15;

export const FIRST_STEPS = ["fee", "krs", "advisor", "card", "orientation"] as const;
export type FirstStep = (typeof FIRST_STEPS)[number];

/** What the database knows about someone in their first year. Nothing here is ticked by hand. */
export type FirstYearFacts = {
  /** The registration fee of the first semester, or the first part of it. */
  hasPaid: boolean;
  krs: "draft" | "submitted" | "approved" | "rejected" | null;
  /** A consultation with the dosen wali, or a message to them. */
  hasMetAdvisor: boolean;
  /** The code of the KTM has been opened once. */
  hasCard: boolean;
  /** Days of the PKKMB, and on how many of them the student checked in. */
  days: number;
  attended: number;
};

export const isOrientationDone = ({ days, attended }: Pick<FirstYearFacts, "days" | "attended">): boolean =>
  days > 0 && attended >= days;

/** The checklist, always in the same order. The steps can be done in any order, except that the fee opens the KRS. */
export function firstSteps(facts: FirstYearFacts): { key: FirstStep; isDone: boolean }[] {
  const isDone: Record<FirstStep, boolean> = {
    fee: facts.hasPaid,
    krs: facts.krs === "approved",
    advisor: facts.hasMetAdvisor,
    card: facts.hasCard,
    orientation: isOrientationDone(facts),
  };
  return FIRST_STEPS.map((key) => ({ key, isDone: isDone[key] }));
}

export const openSteps = (facts: FirstYearFacts): FirstStep[] =>
  firstSteps(facts).flatMap(({ key, isDone }) => (isDone ? [] : [key]));

export type DayState = "attended" | "check_in" | "missed" | "upcoming";

/** What one day of the PKKMB means for a student right now. */
export function dayState(
  day: Pick<EventTimes, "startsAt" | "endsAt">,
  checkedInAt: string | null,
  now: Date,
): DayState {
  if (checkedInAt) return "attended";
  if (now.getTime() >= Date.parse(day.endsAt)) return "missed";
  return isCheckInOpen(day, now) ? "check_in" : "upcoming";
}
