import { gradeFor, semesterGpa, type Attempt } from "@/lib/academic/grades";
import { sksLimit } from "@/lib/academic/krs";

import { COURSES, type CourseSpec, type ProgramKey } from "./curriculum";
import type { Random } from "./random";

type Scores = { assignment: number; uts: number; uas: number };
type Result = { course: CourseSpec; scores: Scores; isFixed: boolean };

/** Students who entered together. `semester` is the one they are in now, so all earlier ones are finished. */
export type Cohort = {
  program: ProgramKey;
  semester: number;
  studentIds: readonly string[];
  /** Courses they take now. Their prerequisites are never failed. */
  current: readonly string[];
  /** How many of them failed one course. */
  failures: number;
};

export type PastSemester = { id: string; startsOn: string; gradesPublishedAt: string };

type HistoryInput = {
  random: Random;
  cohorts: readonly Cohort[];
  /** The semester this many semesters before the current one. */
  semesterBefore: (count: number) => PastSemester;
  courseId: (code: string) => string;
  lecturerIds: Record<ProgramKey, readonly string[]>;
  /** A student whose story is part of the demo: one failed course, one C, and a free choice of 24 SKS. */
  demoStudent: { id: string; failed: string; improvable: string };
};

const FAILED: Scores = { assignment: 58, uts: 41, uas: 38 };
const BARELY_PASSED: Scores = { assignment: 64, uts: 55, uas: 56 };
const FULL_LOAD = 24;
const DEMO_ABILITY = 82;

const round = (value: number) => Math.round(value * 100) / 100;
const clamp = (value: number) => Math.round(Math.min(98, Math.max(35, value)));
const finalScore = ({ assignment, uts, uas }: Scores) => round((assignment * 30 + uts * 30 + uas * 40) / 100);
const raise = (scores: Scores, by: number): Scores => ({
  assignment: Math.min(100, scores.assignment + by),
  uts: Math.min(100, scores.uts + by),
  uas: Math.min(100, scores.uas + by),
});
const sksOf = (courses: readonly CourseSpec[]) => courses.reduce((sum, { sks }) => sum + sks, 0);

/** Classes, enrollments, and published grades of every earlier semester. */
export function buildHistory({ random, cohorts, semesterBefore, courseId, lecturerIds, demoStudent }: HistoryInput) {
  const classes: {
    id: string;
    course_id: string;
    semester_id: string;
    lecturer_id: string;
    section: string;
    capacity: number;
    weight_assignment: number;
    weight_uts: number;
    weight_uas: number;
    grades_published_at: string;
  }[] = [];
  const enrollments: { id: string; student_id: string; class_id: string }[] = [];
  const grades: {
    id: string;
    enrollment_id: string;
    assignment_score: number;
    uts_score: number;
    uas_score: number;
    final_score: number;
    letter: string;
    points: number;
  }[] = [];

  for (const cohort of cohorts) {
    const coursesOf = (semester: number) =>
      COURSES.filter(({ code, semester: planned }) => code.startsWith(cohort.program) && planned === semester);
    const finished = Array.from({ length: cohort.semester - 1 }, (_, index) => coursesOf(index + 1));
    const current = COURSES.filter(({ code }) => cohort.current.includes(code));
    const needed = new Set([...finished.flat(), ...current].flatMap(({ requires }) => requires));

    const people = cohort.studentIds.map((id) => ({
      id,
      ability: id === demoStudent.id ? DEMO_ABILITY : 62 + 28 * ((random.next() + random.next()) / 2),
    }));
    // The weakest ones failed a course from the last two semesters that nothing they took depends on.
    const failable = finished.slice(-2).flatMap((courses) => courses.filter(({ code }) => !needed.has(code)));
    const failed = new Map(
      people
        .filter(({ id }) => id !== demoStudent.id)
        .sort((a, b) => a.ability - b.ability)
        .slice(0, cohort.failures)
        .map(({ id }) => [id, random.pick(failable).code]),
    );

    const classOf = new Map<string, string>();
    finished.forEach((courses, index) => {
      const semester = semesterBefore(cohort.semester - 1 - index);
      courses.forEach((course, position) => {
        const team = lecturerIds[cohort.program];
        const id = random.id();
        classOf.set(course.code, id);
        classes.push({
          id,
          course_id: courseId(course.code),
          semester_id: semester.id,
          lecturer_id: team[(position + index) % team.length]!,
          section: "A",
          capacity: 30,
          weight_assignment: 30,
          weight_uts: 30,
          weight_uas: 40,
          grades_published_at: semester.gradesPublishedAt,
        });
      });
    });

    for (const { id: studentId, ability } of people) {
      const isDemo = studentId === demoStudent.id;
      finished.forEach((courses, index) => {
        const results = courses.map((course): Result => {
          const isFailed = course.code === (isDemo ? demoStudent.failed : failed.get(studentId));
          if (isFailed) return { course, scores: FAILED, isFixed: true };
          if (isDemo && course.code === demoStudent.improvable) {
            return { course, scores: BARELY_PASSED, isFixed: true };
          }
          const near = (offset: number, spread: number) => clamp(ability + offset + (random.next() - 0.5) * 2 * spread);
          const scores = { assignment: near(4, 7), uts: near(-2, 11), uas: near(-1, 11) };
          const missing = 55 - finalScore(scores);
          return { course, scores: missing > 0 ? raise(scores, Math.ceil(missing)) : scores, isFixed: false };
        });

        // The next semester's courses must fit the limit that these results give.
        const next = finished[index + 1];
        const nextLoad = next ? sksOf(next) : isDemo ? FULL_LOAD : sksOf(current);
        while (limitAfter(results) < nextLoad) {
          const lowest = results
            .filter(({ isFixed }) => !isFixed)
            .reduce((low, result) => (finalScore(result.scores) < finalScore(low.scores) ? result : low));
          lowest.scores = raise(lowest.scores, 4);
        }

        for (const { course, scores } of results) {
          const enrollmentId = random.id();
          const final = finalScore(scores);
          const { letter, points } = gradeFor(final);
          enrollments.push({ id: enrollmentId, student_id: studentId, class_id: classOf.get(course.code)! });
          grades.push({
            id: random.id(),
            enrollment_id: enrollmentId,
            assignment_score: scores.assignment,
            uts_score: scores.uts,
            uas_score: scores.uas,
            final_score: final,
            letter,
            points,
          });
        }
      });
    }
  }

  return { classes, enrollments, grades };
}

function limitAfter(results: readonly Result[]): number {
  const attempts = results.map(({ course, scores }): Attempt => ({
    courseId: course.code,
    sks: course.sks,
    points: gradeFor(finalScore(scores)).points,
    semesterStartsOn: "",
  }));
  return sksLimit(semesterGpa(attempts, ""));
}
