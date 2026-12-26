import { bestAttempts, canImprove, isPassed, type Attempt } from "./grades";

/** One semester outside the program: from semester 5 on, and no more SKS than this. */
export const MBKM_FROM_SEMESTER = 5;
export const MBKM_MAX_SKS = 20;

export const MBKM_KINDS = [
  "exchange",
  "internship",
  "teaching",
  "research",
  "humanitarian",
  "entrepreneurship",
  "independent_study",
  "village",
] as const;
export type MbkmKind = (typeof MBKM_KINDS)[number];

/** The dosen wali decides first, then an admin. The supervisor's grades finish it. */
export const MBKM_STATUSES = ["advisor", "admin", "active", "finished", "rejected"] as const;
export type MbkmStatus = (typeof MBKM_STATUSES)[number];

/** Only while nobody has decided for good. */
export const isMbkmOpen = (status: MbkmStatus): boolean => status === "advisor" || status === "admin";
export const isMbkmRunning = (status: MbkmStatus): boolean => status === "active" || status === "finished";

type Course = { id: string; kind: string; requires: readonly string[] };

/**
 * The courses an MBKM can replace: regular ones of the program that the student may take now. The same rule as for a
 * KRS, without a class. submit_mbkm checks it again in the database.
 */
export function mbkmCourses<T extends Course>(courses: readonly T[], attempts: readonly Attempt[]): T[] {
  const best = bestAttempts(attempts);
  const pointsOf = (courseId: string) => best.get(courseId)?.points ?? 0;
  return courses.filter(
    ({ id, kind, requires }) =>
      kind === "regular" &&
      (!isPassed(pointsOf(id)) || canImprove(pointsOf(id))) &&
      requires.every((courseId) => isPassed(pointsOf(courseId))),
  );
}
