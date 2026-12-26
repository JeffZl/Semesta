import { isCheckInOpen } from "./events";
import type { ThesisStatus } from "./thesis";

export const GRADUATION_SKS = 144;
export const GRADUATION_MIN_GPA = 2.0;
export const GRADUATION_POINTS = 100;

/** What an activity is worth once the dosen wali approves it. The database has the same numbers. */
export const ACTIVITY_POINTS = {
  organization: 30,
  competition: 25,
  committee: 15,
  volunteer: 15,
  training: 10,
} as const;
export type ActivityKind = keyof typeof ACTIVITY_POINTS;
export const ACTIVITY_KINDS = Object.keys(ACTIVITY_POINTS) as [ActivityKind, ...ActivityKind[]];
/** For every event the student checked in to. */
export const EVENT_POINTS = 10;

/** What the database knows. The names of the missing courses are not needed to decide. */
export type GraduationFacts = {
  passedSks: number;
  gpa: number | null;
  /** Required courses that are not passed yet. */
  missing: number;
  thesis: ThesisStatus | null;
  points: number;
  billsPaid: boolean;
  hasThesisFile: boolean;
  library: boolean;
  lab: boolean;
};

export const STUDY_CHECKS = ["sks", "courses", "gpa", "thesis", "points"] as const;
/** Bebas tanggungan: the first two are checked by the system, the others by an admin. */
export const CLEARANCE_CHECKS = ["bills", "file", "library", "lab"] as const;
export type GraduationCheck = {
  code: (typeof STUDY_CHECKS)[number] | (typeof CLEARANCE_CHECKS)[number];
  isMet: boolean;
};

/** Every requirement, met or not. can_graduate checks the same in the database. */
export const graduationChecks = (facts: GraduationFacts): GraduationCheck[] => [
  { code: "sks", isMet: facts.passedSks >= GRADUATION_SKS },
  { code: "courses", isMet: facts.missing === 0 },
  { code: "gpa", isMet: (facts.gpa ?? 0) >= GRADUATION_MIN_GPA },
  { code: "thesis", isMet: facts.thesis === "finished" },
  { code: "points", isMet: facts.points >= GRADUATION_POINTS },
  { code: "bills", isMet: facts.billsPaid },
  { code: "file", isMet: facts.hasThesisFile },
  { code: "library", isMet: facts.library },
  { code: "lab", isMet: facts.lab },
];

export const isReadyToGraduate = (facts: GraduationFacts): boolean =>
  graduationChecks(facts).every(({ isMet }) => isMet);

export type Predicate = "satisfactory" | "very_satisfactory" | "honors";
export const HONORS_MAX_SEMESTERS = 8;

/** Null below 2.76. A high IPK after a failed course, or after more than 8 semesters, is Sangat Memuaskan. */
export function predicateOf(result: { gpa: number; semesters: number; hasFailed: boolean }): Predicate | null {
  if (result.gpa > 3.5 && result.semesters <= HONORS_MAX_SEMESTERS && !result.hasFailed) return "honors";
  if (result.gpa > 3) return "very_satisfactory";
  return result.gpa >= 2.76 ? "satisfactory" : null;
}

export type PeriodState = "none" | "early" | "open" | "closed";

/** closesAt is the first moment that is too late. */
export function periodState(period: { opensAt: string; closesAt: string } | null, now: Date): PeriodState {
  if (!period) return "none";
  if (now < new Date(period.opensAt)) return "early";
  return now < new Date(period.closesAt) ? "open" : "closed";
}

export const TOGA_SIZES = ["S", "M", "L", "XL", "XXL"] as const;
export type TogaSize = (typeof TOGA_SIZES)[number];
export const MAX_GUESTS = 2;

export type CeremonyTimes = { startsAt: string; endsAt: string; registrationClosesAt: string };
export type CeremonyState =
  /** For people with a seat. */
  | "attended"
  | "check_in"
  | "registered"
  | "missed"
  /** For everyone else. */
  | "over"
  | "closed"
  | "full"
  | "open";

/** What a wisuda means for one graduate right now. Exactly one of these is always true. */
export function ceremonyState(
  ceremony: CeremonyTimes & { quota: number; taken: number },
  own: { checkedInAt: string | null } | null,
  now: Date,
): CeremonyState {
  const isOver = now >= new Date(ceremony.endsAt);
  if (own?.checkedInAt) return "attended";
  if (own) return isOver ? "missed" : isCheckInOpen(ceremony, now) ? "check_in" : "registered";
  if (isOver) return "over";
  if (now >= new Date(ceremony.registrationClosesAt)) return "closed";
  return ceremony.taken >= ceremony.quota ? "full" : "open";
}

/** The toga, the guests, and the seat itself can change as long as someone else could still register. */
export const canChangeSeat = (ceremony: CeremonyTimes, own: { checkedInAt: string | null } | null, now: Date) =>
  own !== null && own.checkedInAt === null && now < new Date(ceremony.registrationClosesAt);

export const OCCUPATIONS = ["working", "business", "studying", "searching"] as const;
export type Occupation = (typeof OCCUPATIONS)[number];
export const WAITING_TIMES = ["before", "within_3", "within_6", "later"] as const;
export type WaitingTime = (typeof WAITING_TIMES)[number];
/** How long it took and whether the study fits are only asked about work. */
export const hasWork = (occupation: Occupation): boolean => occupation === "working" || occupation === "business";
/** Below this number nobody sees the answers. */
export const MIN_TRACER_RESPONSES = 5;
