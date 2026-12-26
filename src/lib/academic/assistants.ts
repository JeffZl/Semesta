/** For every finished position. activity_points counts the same. */
export const ASSISTANT_POINTS = 15;
/** assistant_problem checks the same numbers, and B+ or better in the course for a class. */
export const ASSISTANT_MIN_GPA = { class: 3, unit: 2.75 } as const;
export const MAX_DAY_HOURS = 12;

export const APPLICATION_STATUSES = ["submitted", "chosen", "approved", "rejected", "ended"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

type Position = {
  status: ApplicationStatus;
  /** Whether its semester is the active one. */
  isCurrent: boolean;
  /** The semester is over, and at least one day was confirmed. */
  isFinished: boolean;
};
export type PositionState = "submitted" | "chosen" | "running" | "finished" | "over" | "rejected" | "ended";

/** How an application or a position stands. Nobody decides any more once the semester is over. */
export function positionState({ status, isCurrent, isFinished }: Position): PositionState {
  if (status === "rejected" || status === "ended") return status;
  if (status === "approved") return isFinished ? "finished" : isCurrent ? "running" : "over";
  return isCurrent ? status : "over";
}

type Opening = { problem: string | null; closesAt: string; places: number; taken: number };

/** Why a student cannot apply now, or null. apply_as_assistant checks the same in the same order. */
export function openingBlock({ problem, closesAt, places, taken }: Opening, now: Date): string | null {
  if (problem) return problem;
  if (Date.parse(closesAt) <= now.getTime()) return "vacancy_closed";
  return taken >= places ? "vacancy_full" : null;
}

/** "1,5" and "1.5" are both one and a half hours. Null for anything but whole and half hours up to 12. */
export function readHours(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  if (!/^\d{1,2}(\.[05])?$/.test(clean)) return null;
  const hours = Number(clean);
  return hours > 0 && hours <= MAX_DAY_HOURS ? hours : null;
}

type Work = { hours: number; status: "pending" | "confirmed" | "returned" };

/** Only confirmed hours count. */
export const confirmedHours = (entries: readonly Work[]): number =>
  entries.reduce((sum, { hours, status }) => sum + (status === "confirmed" ? hours : 0), 0);
