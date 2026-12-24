/** The grade scale, from best to worst. `from` is the lowest score that earns the letter. */
export const GRADE_SCALE = [
  { letter: "A", from: 85, points: 4.0 },
  { letter: "A-", from: 80, points: 3.7 },
  { letter: "B+", from: 75, points: 3.3 },
  { letter: "B", from: 70, points: 3.0 },
  { letter: "B-", from: 65, points: 2.7 },
  { letter: "C+", from: 60, points: 2.3 },
  { letter: "C", from: 55, points: 2.0 },
  { letter: "D", from: 40, points: 1.0 },
  { letter: "E", from: 0, points: 0.0 },
] as const;

export type Letter = (typeof GRADE_SCALE)[number]["letter"];

const PASSING_POINTS = 2.0;
/** C and C+ may be taken again to improve them. B- and better may not. */
const BEST_IMPROVABLE_POINTS = 2.3;

export function gradeFor(score: number): (typeof GRADE_SCALE)[number] {
  const grade = GRADE_SCALE.find(({ from }) => score >= from);
  if (!grade || score > 100) throw new RangeError(`Not a score: ${score}`);
  return grade;
}

export const isPassed = (points: number): boolean => points >= PASSING_POINTS;
export const canImprove = (points: number): boolean => isPassed(points) && points <= BEST_IMPROVABLE_POINTS;

/** One published result. A retake is another attempt at the same course. */
export type Attempt = { courseId: string; sks: number; points: number; semesterStartsOn: string };

function weightedAverage(attempts: readonly Attempt[]): number | null {
  const sks = attempts.reduce((sum, attempt) => sum + attempt.sks, 0);
  if (sks === 0) return null;
  const total = attempts.reduce((sum, attempt) => sum + attempt.sks * attempt.points, 0);
  // Points have one decimal. Rounding first keeps 2.9999999 from missing a limit of 3.00.
  return Math.round((Math.round(total * 10) / 10 / sks) * 100) / 100;
}

/** The best attempt at each course. */
export function bestAttempts(attempts: readonly Attempt[]): Map<string, Attempt> {
  const best = new Map<string, Attempt>();
  for (const attempt of attempts) {
    const current = best.get(attempt.courseId);
    if (!current || attempt.points > current.points) best.set(attempt.courseId, attempt);
  }
  return best;
}

/** IPS: every result of one semester, failed ones included. Null without grades. */
export const semesterGpa = (attempts: readonly Attempt[], semesterStartsOn: string): number | null =>
  weightedAverage(attempts.filter((attempt) => attempt.semesterStartsOn === semesterStartsOn));

/** IPK: the best result of each course, counted once. Null without grades. */
export const cumulativeGpa = (attempts: readonly Attempt[]): number | null =>
  weightedAverage([...bestAttempts(attempts).values()]);

export const passedSks = (attempts: readonly Attempt[]): number =>
  [...bestAttempts(attempts).values()].reduce((sum, { sks, points }) => sum + (isPassed(points) ? sks : 0), 0);

/** The IPS of the latest semester with grades before this one. Semesters on leave have none, so they are skipped. */
export function previousGpa(attempts: readonly Attempt[], before: string): number | null {
  const latest = attempts
    .map(({ semesterStartsOn }) => semesterStartsOn)
    .filter((startsOn) => startsOn < before)
    .sort()
    .at(-1);
  return latest ? semesterGpa(attempts, latest) : null;
}
