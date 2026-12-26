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

/** The three parts of a final grade. Null when it is not entered yet. */
export type ScoreParts<Value = number | null> = { assignment: Value; uts: Value; uas: Value };
export const DEFAULT_WEIGHTS: ScoreParts<number> = { assignment: 30, uts: 30, uas: 40 };

/** The weighted score with two decimals, or null while a part is missing. */
export function finalScore(scores: ScoreParts, weights: ScoreParts<number>): number | null {
  const { assignment, uts, uas } = scores;
  if (assignment === null || uts === null || uas === null) return null;
  // Whole hundredths first, so 84.995 is not lost to rounding inside the computer.
  const total = [
    [assignment, weights.assignment],
    [uts, weights.uts],
    [uas, weights.uas],
  ].reduce((sum, [score, weight]) => sum + Math.round(score! * 100) * weight!, 0);
  return Math.round(total / 100) / 100;
}

/** The average over every assignment that is due. Work that was never handed in counts as 0. */
export function assignmentAverage(scores: readonly number[], dueCount: number): number | null {
  if (dueCount === 0) return null;
  return Math.round((scores.reduce((sum, score) => sum + score, 0) / dueCount) * 100) / 100;
}

export const isPassed = (points: number): boolean => points >= PASSING_POINTS;
export const canImprove = (points: number): boolean => isPassed(points) && points <= BEST_IMPROVABLE_POINTS;

/** One published result. A retake is another attempt at the same course. */
export type Attempt = {
  courseId: string;
  sks: number;
  points: number;
  semesterStartsOn: string;
  /** From a semester antara. It counts in the IPK, but never for the next SKS limit. */
  isShort?: boolean;
};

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

/**
 * The IPS of the latest semester with grades before this one. Semesters on leave have none, so they are skipped, and
 * so is a semester antara.
 */
export function previousGpa(attempts: readonly Attempt[], before: string): number | null {
  const latest = attempts
    .filter(({ isShort }) => !isShort)
    .map(({ semesterStartsOn }) => semesterStartsOn)
    .filter((startsOn) => startsOn < before)
    .sort()
    .at(-1);
  return latest ? semesterGpa(attempts, latest) : null;
}

/** Below this, the student and their advisor see a warning. Nobody is ever expelled automatically. */
export const LOW_GPA = 2.0;
export const isLowGpa = (gpa: number | null): boolean => gpa !== null && gpa < LOW_GPA;

/** Every semester with grades, the oldest first, with the IPS and the IPK up to then. */
export function semesterSummaries(attempts: readonly Attempt[]) {
  return [...new Set(attempts.map(({ semesterStartsOn }) => semesterStartsOn))].sort().map((startsOn) => {
    const own = attempts.filter(({ semesterStartsOn }) => semesterStartsOn === startsOn);
    return {
      startsOn,
      sks: own.reduce((sum, { sks }) => sum + sks, 0),
      passedSks: own.reduce((sum, { sks, points }) => sum + (isPassed(points) ? sks : 0), 0),
      gpa: weightedAverage(own),
      cumulativeGpa: cumulativeGpa(attempts.filter(({ semesterStartsOn }) => semesterStartsOn <= startsOn)),
    };
  });
}

/** Courses taken more than once, with every attempt from the first to the last. */
export function repeatedCourses<T extends Attempt>(attempts: readonly T[]): T[][] {
  const byCourse = new Map<string, T[]>();
  for (const attempt of attempts) byCourse.set(attempt.courseId, [...(byCourse.get(attempt.courseId) ?? []), attempt]);
  return [...byCourse.values()]
    .filter((own) => own.length > 1)
    .map((own) => own.toSorted((a, b) => a.semesterStartsOn.localeCompare(b.semesterStartsOn)));
}

export type Prerequisite = { courseId: string; requiredCourseId: string };

/** Failed courses that are not passed yet, with the courses that cannot be taken until they are. */
export function blockedCourses(attempts: readonly Attempt[], rules: readonly Prerequisite[]) {
  const best = bestAttempts(attempts);
  return [...best.values()]
    .filter(({ points }) => !isPassed(points))
    .map(({ courseId }) => {
      const blocked = new Set<string>();
      const waiting = [courseId];
      // A blocked course also blocks what comes after it.
      for (let required = waiting.pop(); required; required = waiting.pop()) {
        for (const rule of rules) {
          if (rule.requiredCourseId !== required || blocked.has(rule.courseId) || best.has(rule.courseId)) continue;
          blocked.add(rule.courseId);
          waiting.push(rule.courseId);
        }
      }
      return { courseId, blocks: [...blocked] };
    });
}
