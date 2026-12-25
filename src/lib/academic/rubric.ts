export type Criterion = { id: string; title: string; description: string; points: number };

/** The points of all criteria together, so a rubric gives a score from 0 to 100. */
export const RUBRIC_TOTAL = 100;
export const FEWEST_CRITERIA = 2;
export const MOST_CRITERIA = 8;

/** Typed text such as "27,5". Null when it is not a number from 0 to the limit. */
export function parsePoints(text: string, limit: number): number | null {
  const value = text.trim();
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(value)) return null;
  const points = Number(value.replace(",", "."));
  return points <= limit ? points : null;
}

const inCents = (value: number) => Math.round(value * 100);
export const sumPoints = (points: readonly number[]): number =>
  points.reduce((sum, value) => sum + inCents(value), 0) / 100;

/** The score so far, and whether every criterion has valid points. */
export function rubricScore(
  criteria: readonly Pick<Criterion, "id" | "points">[],
  typed: Readonly<Record<string, string>>,
): { score: number; isComplete: boolean } {
  const given = criteria.map(({ id, points }) => parsePoints(typed[id] ?? "", points));
  return { score: sumPoints(given.map((value) => value ?? 0)), isComplete: given.every((value) => value !== null) };
}

/** The first thing that is wrong with a rubric, as an error code. */
export function rubricProblem(
  criteria: readonly { title: string; points: number }[],
): "rubric_count" | "criterion_required" | "rubric_total" | null {
  if (criteria.length < FEWEST_CRITERIA || criteria.length > MOST_CRITERIA) return "rubric_count";
  if (criteria.some(({ title }) => title.trim() === "")) return "criterion_required";
  const isWhole = criteria.every(({ points }) => Number.isInteger(points) && points >= 1);
  return isWhole && sumPoints(criteria.map(({ points }) => points)) === RUBRIC_TOTAL ? null : "rubric_total";
}
