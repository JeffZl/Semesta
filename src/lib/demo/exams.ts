import type { LearningClass } from "./learning";
import type { Period } from "./periods";
import type { Random } from "./random";

type Session = { id: string; class_id: string; type: "lecture" | "uts" | "uas"; ends_at: string };
type Input = {
  random: Random;
  now: Date;
  period: Period;
  classes: readonly LearningClass[];
  sessions: readonly Session[];
  enrollments: readonly { id: string; student_id: string; class_id: string }[];
  demoStudentId: string;
  demoLecturerId: string;
};

const DEMO_SCORES = { assignment: 84, uts: 78 };
const STRUGGLING_ABILITY = 50;

/** Seats for the exams that are planned, and the scores that lecturers have entered so far. Nothing is final yet. */
export function buildExams(input: Input) {
  const { random, now, period } = input;
  const exam_seats: { id: string; session_id: string; student_id: string; seat_number: number }[] = [];
  const grades: {
    id: string;
    enrollment_id: string;
    assignment_score: number | null;
    uts_score: number;
    uas_score: null;
    final_score: null;
    letter: null;
    points: null;
  }[] = [];
  if (period === "krs") return { exam_seats, grades };

  for (const item of input.classes) {
    for (const session of input.sessions.filter(({ class_id }) => class_id === item.id)) {
      // Seats for the UAS are only given out near the end of the semester.
      if (session.type === "lecture" || (session.type === "uas" && period !== "uas")) continue;
      random.shuffle(item.studentIds).forEach((studentId, index) => {
        exam_seats.push({ id: random.id(), session_id: session.id, student_id: studentId, seat_number: index + 1 });
      });
    }

    const uts = input.sessions.find(({ class_id, type }) => class_id === item.id && type === "uts");
    if (period !== "uas" || !uts || Date.parse(uts.ends_at) > now.getTime()) continue;
    const others = item.studentIds.filter((id) => id !== input.demoStudentId);
    const struggling = new Set([others[2], others[6]]);
    for (const studentId of item.studentIds) {
      const isDemo = studentId === input.demoStudentId;
      const ability = struggling.has(studentId) ? STRUGGLING_ABILITY : 64 + random.next() * 26;
      const near = (offset: number) => Math.round(Math.min(98, Math.max(30, ability + offset + random.next() * 8)));
      grades.push({
        id: random.id(),
        enrollment_id: input.enrollments.find((row) => row.class_id === item.id && row.student_id === studentId)!.id,
        // The demo lecturer still has to fill this in, from the scores of the assignments.
        assignment_score: item.lecturerId === input.demoLecturerId ? null : isDemo ? DEMO_SCORES.assignment : near(2),
        uts_score: isDemo ? DEMO_SCORES.uts : near(-8),
        uas_score: null,
        final_score: null,
        letter: null,
        points: null,
      });
    }
  }
  return { exam_seats, grades };
}
