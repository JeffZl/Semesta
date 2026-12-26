import type { Letter } from "@/lib/academic/grades";

import { COURSES } from "./curriculum";
import type { Random } from "./random";

type Input = {
  random: Random;
  studentId: string;
  /** The semester of study the demo student is in. */
  semester: number;
  /** What they take now, or chose in the KRS period. In a semester antara only what they repeat. */
  current: readonly string[];
  /** Codes of the courses they took before. */
  taken: readonly string[];
  courseId: (code: string) => string;
};

/** What the demo student expects this semester, in the order of their courses. */
const EXPECTED: readonly Letter[] = ["B+", "A-", "B", "A-", "B+", "A", "B"];
/** Not in the plan yet, so visitors can add them. */
const LEFT_OUT = ["IF607", "IF705"];
/** A course of a ganjil that is planned for a genap. */
const WRONG_TERM = { code: "IF507", semester: 6 };
/** Planned after the two courses that need it, so the warning about prerequisites can be seen. */
const TOO_LATE = { code: "IF601", semester: 8 };

/**
 * The plan of the demo student until graduation, with one mistake of each kind that the page warns about:
 * a course in the wrong term, and a prerequisite that comes too late.
 */
export function buildPlans({ random, studentId, semester, current, taken, courseId }: Input) {
  const row = (code: string, planned: number, expected: Letter | null) => ({
    id: random.id(),
    student_id: studentId,
    course_id: courseId(code),
    semester: planned,
    expected_letter: expected,
  });
  const later = COURSES.filter(
    ({ code }) =>
      code.startsWith("IF") && ![...current, ...taken, ...LEFT_OUT].includes(code) && code !== TOO_LATE.code,
  );
  return {
    course_plans: [
      ...current.map((code, index) => row(code, semester, EXPECTED[index % EXPECTED.length]!)),
      ...later.map((course) =>
        row(
          course.code,
          course.code === WRONG_TERM.code ? WRONG_TERM.semester : Math.max(course.semester, semester + 1),
          null,
        ),
      ),
      row(TOO_LATE.code, TOO_LATE.semester, null),
    ],
  };
}
