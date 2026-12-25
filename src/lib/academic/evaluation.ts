/** What students judge, in the order of the form. The database has a column with the same name for each. */
export const EVALUATION_QUESTIONS = ["preparation", "clarity", "punctuality", "fairness", "support"] as const;
export type EvaluationQuestion = (typeof EVALUATION_QUESTIONS)[number];

/** From "strongly disagree" to "strongly agree". */
export const EVALUATION_SCALE = [1, 2, 3, 4, 5] as const;
export const HIGHEST_ANSWER = 5;

/** With fewer answers a lecturer could guess who wrote what. The database has the same number. */
export const MIN_EVALUATION_RESPONSES = 5;

export type EvaluationState = "waiting_for_grades" | "too_few" | "shown";

/** Results wait for the grades, so an answer can never change one. */
export function evaluationState({ isPublished, responses }: { isPublished: boolean; responses: number }) {
  if (!isPublished) return "waiting_for_grades" satisfies EvaluationState;
  return (responses < MIN_EVALUATION_RESPONSES ? "too_few" : "shown") satisfies EvaluationState;
}

/** One number for the whole class: the average of the questions. Null when they are hidden. */
export function overallAverage(averages: Record<EvaluationQuestion, number> | null): number | null {
  if (!averages) return null;
  const sum = EVALUATION_QUESTIONS.reduce((total, question) => total + averages[question], 0);
  return Math.round((sum / EVALUATION_QUESTIONS.length) * 10) / 10;
}
