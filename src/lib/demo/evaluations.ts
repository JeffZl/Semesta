import { EVALUATION_QUESTIONS, HIGHEST_ANSWER, type EvaluationQuestion } from "@/lib/academic/evaluation";

import type { Random } from "./random";

type Input = {
  random: Random;
  now: Date;
  /** Regular classes of the last semester, and of this one. */
  classes: readonly { id: string; lecturer_id: string; grades_published_at: string | null }[];
  sessions: readonly { class_id: string; type: string; status: string; ends_at: string }[];
  enrollments: readonly { student_id: string; class_id: string }[];
  demoStudentId: string;
  finalStudentId: string;
  demoLecturerId: string;
};

const ANSWERED_BEFORE = 0.85;
const ANSWERED_NOW = 0.5;
/** Some things are easier to do well than others. */
const OFFSET: Record<EvaluationQuestion, number> = {
  preparation: 0.3,
  clarity: -0.4,
  punctuality: 0.4,
  fairness: 0,
  support: -0.1,
};

/**
 * Who answered, and apart from that what was answered. The demo student still has to evaluate one class of last
 * semester, so a visitor can see the KHS open.
 */
export function buildEvaluations(input: Input) {
  const { random, now, classes, sessions, enrollments, demoStudentId, finalStudentId, demoLecturerId } = input;
  const evaluation_receipts: { id: string; class_id: string; student_id: string }[] = [];
  const answers: ({ class_id: string } & Record<EvaluationQuestion, number>)[] = [];

  const ownClasses = new Set(
    enrollments.filter(({ student_id }) => student_id === demoStudentId).map(({ class_id }) => class_id),
  );
  const finished = classes.filter(({ id, grades_published_at }) => grades_published_at !== null && ownClasses.has(id));
  // With the demo lecturer if possible, so the answer can be followed to the other side.
  const waiting = finished.find(({ lecturer_id }) => lecturer_id === demoLecturerId) ?? finished[0];

  const quality = new Map<string, number>();
  for (const item of classes) {
    if (!quality.has(item.lecturer_id)) quality.set(item.lecturer_id, 3.6 + random.next() * 0.9);
    const lastLecture = sessions
      .filter(({ class_id, type, status }) => class_id === item.id && type === "lecture" && status === "scheduled")
      .reduce((latest, { ends_at }) => Math.max(latest, Date.parse(ends_at)), 0);
    const isFinished = item.grades_published_at !== null;
    if (!isFinished && (lastLecture === 0 || lastLecture > now.getTime())) continue;

    for (const { student_id } of enrollments.filter(({ class_id }) => class_id === item.id)) {
      const isDemo = student_id === demoStudentId;
      const hasAnswered =
        isDemo || student_id === finalStudentId
          ? isFinished && !(isDemo && item === waiting)
          : random.next() < (isFinished ? ANSWERED_BEFORE : ANSWERED_NOW);
      if (!hasAnswered) continue;
      evaluation_receipts.push({ id: random.id(), class_id: item.id, student_id });
      const mood = (random.next() - 0.5) * 1.4;
      const answer = (question: EvaluationQuestion) => {
        const value = quality.get(item.lecturer_id)! + OFFSET[question] + mood + (random.next() - 0.5) * 1.6;
        return Math.min(HIGHEST_ANSWER, Math.max(1, Math.round(value)));
      };
      answers.push({
        class_id: item.id,
        ...(Object.fromEntries(EVALUATION_QUESTIONS.map((question) => [question, answer(question)])) as Record<
          EvaluationQuestion,
          number
        >),
      });
    }
  }

  // In another order than the receipts, so their places in the table say nothing either.
  const evaluation_responses = random.shuffle(answers).map((row) => ({ id: random.id(), ...row }));
  return { evaluation_receipts, evaluation_responses };
}
