import { bestAttempts, canImprove, cumulativeGpa, isPassed, passedSks, type Attempt } from "./grades";
import { INTERNSHIP_MIN_SKS, isInternship, type InternshipKind } from "./internship";

export const FIRST_SEMESTER_SKS = 20;
const SKS_LIMITS = [
  { from: 3.0, limit: 24 },
  { from: 2.5, limit: 21 },
  { from: 2.0, limit: 18 },
  { from: 1.5, limit: 15 },
  { from: 0, limit: 12 },
] as const;

/** In a semester antara, whatever the results were. */
export const SHORT_SEMESTER_SKS = 9;

export const THESIS_MIN_SKS = 120;
export const THESIS_MIN_GPA = 2.0;

/** The most SKS a student may take. Null means there are no grades yet, as in the first semester. */
export const sksLimit = (previousGpa: number | null): number =>
  previousGpa === null ? FIRST_SEMESTER_SKS : (SKS_LIMITS.find(({ from }) => previousGpa >= from)?.limit ?? 12);

/** Everything except a regular course has no weekly time, and a grade for one student at a time. */
export type CourseKind = "regular" | "thesis" | InternshipKind;

export type Meeting = { weekday: number; startTime: string; endTime: string };

export type KrsClass = {
  id: string;
  courseId: string;
  sks: number;
  isRequired: boolean;
  kind: CourseKind;
  requires: readonly string[];
  meetings: readonly Meeting[];
  capacity: number;
  /** Seats used by others: enrolled students and submitted KRS. Not this student's own. */
  taken: number;
};

/** Why this student may take a course: for the first time, again after failing, or to improve a C or C+. */
export type CourseStanding = "new" | "must_retake" | "can_retake" | "can_improve" | "passed";

export function courseStanding(
  course: Pick<KrsClass, "courseId" | "isRequired">,
  attempts: readonly Attempt[],
): CourseStanding {
  const best = bestAttempts(attempts).get(course.courseId);
  if (!best) return "new";
  if (!isPassed(best.points)) return course.isRequired ? "must_retake" : "can_retake";
  return canImprove(best.points) ? "can_improve" : "passed";
}

export type KrsProblem =
  | { code: "already_passed" }
  | { code: "retake_only" }
  | { code: "prerequisite_missing"; courseIds: string[] }
  | { code: "thesis_requirements" }
  | { code: "internship_requirements"; need: number }
  | { code: "same_course"; classId: string }
  | { code: "clash"; classId: string }
  | { code: "class_full" }
  | { code: "over_limit"; total: number; limit: number };

export const meetingsClash = (a: readonly Meeting[], b: readonly Meeting[]): boolean =>
  a.some((one) =>
    b.some((two) => one.weekday === two.weekday && one.startTime < two.endTime && two.startTime < one.endTime),
  );

type Context = { attempts: readonly Attempt[]; chosen: readonly KrsClass[]; limit: number; isShort?: boolean };

/**
 * Every reason a class cannot be taken next to the classes already chosen. Empty means it can.
 * submit_krs checks the same rules in the database, because only there can nobody change them.
 */
export function krsProblems(candidate: KrsClass, { attempts, chosen, limit, isShort }: Context): KrsProblem[] {
  const others = chosen.filter(({ id }) => id !== candidate.id);
  const best = bestAttempts(attempts);
  const problems: KrsProblem[] = [];

  if (courseStanding(candidate, attempts) === "passed") problems.push({ code: "already_passed" });
  // A semester antara has no time for something new.
  if (isShort && (candidate.kind !== "regular" || !best.has(candidate.courseId)))
    problems.push({ code: "retake_only" });

  const missing = candidate.requires.filter((courseId) => !isPassed(best.get(courseId)?.points ?? 0));
  if (missing.length > 0) problems.push({ code: "prerequisite_missing", courseIds: missing });

  const passed = passedSks(attempts);
  if (candidate.kind === "thesis" && (passed < THESIS_MIN_SKS || (cumulativeGpa(attempts) ?? 0) < THESIS_MIN_GPA)) {
    problems.push({ code: "thesis_requirements" });
  }
  if (isInternship(candidate.kind) && passed < INTERNSHIP_MIN_SKS[candidate.kind]) {
    problems.push({ code: "internship_requirements", need: INTERNSHIP_MIN_SKS[candidate.kind] });
  }

  const same = others.find(({ courseId }) => courseId === candidate.courseId);
  if (same) problems.push({ code: "same_course", classId: same.id });

  const clash = others.find((other) => other !== same && meetingsClash(other.meetings, candidate.meetings));
  if (clash) problems.push({ code: "clash", classId: clash.id });

  if (candidate.taken >= candidate.capacity) problems.push({ code: "class_full" });

  const total = others.reduce((sum, { sks }) => sum + sks, candidate.sks);
  if (total > limit) problems.push({ code: "over_limit", total, limit });

  return problems;
}

/** A queue is for people who only miss a seat. Any other problem would keep them from getting one. */
export const canWait = (problems: readonly KrsProblem[]): boolean =>
  problems.length === 1 && problems[0]!.code === "class_full";

const STANDING_ORDER: Record<CourseStanding, number> = {
  must_retake: 0,
  can_retake: 1,
  new: 2,
  can_improve: 3,
  passed: 4,
};
/** Failed courses come first, and finished ones last. */
export const compareStanding = (a: CourseStanding, b: CourseStanding): number => STANDING_ORDER[a] - STANDING_ORDER[b];
