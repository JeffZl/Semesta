import { finalScore, gradeFor, type Letter, type ScoreParts } from "./grades";

/** Counted from the moment the grades were published. The database has the same number. */
export const APPEAL_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export const appealClosesAt = (publishedAt: string): Date => new Date(Date.parse(publishedAt) + APPEAL_DAYS * DAY_MS);
export const isAppealOpen = (publishedAt: string | null, now: Date): boolean =>
  publishedAt !== null && now < appealClosesAt(publishedAt);

/** What a correction would make of a grade. Null while a part is missing or is not a score. */
export function correctedGrade(
  scores: { [Part in keyof ScoreParts]: number | null | undefined },
  weights: ScoreParts<number>,
): { final: number; letter: Letter } | null {
  const { assignment = null, uts = null, uas = null } = scores;
  const final = finalScore({ assignment, uts, uas }, weights);
  return final === null ? null : { final, letter: gradeFor(final).letter };
}
