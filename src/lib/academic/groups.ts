/** Who puts the groups of an assignment together. Null for individual work. */
export type GroupMode = "students" | "lecturer";
export type GroupRules = { mode: GroupMode; min: number; max: number; closesAt: string | null };

export const SMALLEST_GROUP = 2;
export const LARGEST_GROUP = 10;
export const MAX_GROUP_TASKS = 50;

/** Students choose their own group until this moment. The lecturer can still change it afterwards. */
export const canChooseGroup = ({ mode, closesAt }: GroupRules, now: Date): boolean =>
  mode === "students" && closesAt !== null && now.getTime() < Date.parse(closesAt);

/**
 * Turns the scores of a group back into one score and its exceptions. The score that most members have is
 * the one for the group, unless it is already known from a rubric. Null when nobody has a score.
 */
export function splitGroupScores(
  scores: readonly { studentId: string; score: number | null }[],
  known: number | null = null,
): {
  score: number | null;
  exceptions: ReadonlyMap<string, number>;
} {
  const given = scores.flatMap(({ studentId, score }) => (score === null ? [] : [{ studentId, score }]));
  const counts = new Map<number, number>();
  for (const { score } of given) counts.set(score, (counts.get(score) ?? 0) + 1);
  let common = known;
  if (known === null) {
    for (const [score, count] of counts) if (common === null || count > counts.get(common)!) common = score;
  }
  return {
    score: common,
    exceptions: new Map(given.flatMap(({ studentId, score }) => (score === common ? [] : [[studentId, score]]))),
  };
}
