import { DEFAULT_WEIGHTS, finalScore as weigh, gradeFor, semesterGpa, type Attempt } from "@/lib/academic/grades";
import { sksLimit } from "@/lib/academic/krs";

import { COURSES, type CourseSpec, type ProgramKey } from "./curriculum";
import type { Random } from "./random";

type Scores = { assignment: number; uts: number; uas: number };
type Result = { course: CourseSpec; scores: Scores; isFixed: boolean; classId: string };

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
  /** Failed a course and passed it when a younger year took it, this many semesters later. */
  retaker: { id: string; code: string; semestersLater: number };
  /** Who barely passed which course, so they can improve it. */
  improvers: ReadonlyMap<string, ReadonlySet<string>>;
  /** Had one bad semester: an IPS below 2.00 in the latest one. */
  strugglingId: string;
};

const FAILED: Scores = { assignment: 58, uts: 41, uas: 38 };
const BARELY_PASSED: Scores = { assignment: 64, uts: 55, uas: 56 };
const FULL_LOAD = 24;
const DEMO_ABILITY = 82;

const clamp = (value: number) => Math.round(Math.min(98, Math.max(35, value)));
const finalScore = (scores: Scores) => weigh(scores, DEFAULT_WEIGHTS)!;
const raise = (scores: Scores, by: number): Scores => ({
  assignment: Math.min(100, scores.assignment + by),
  uts: Math.min(100, scores.uts + by),
  uas: Math.min(100, scores.uas + by),
});
const sksOf = (courses: readonly CourseSpec[]) => courses.reduce((sum, { sks }) => sum + sks, 0);

/** Classes, enrollments, and published grades of every earlier semester. */
export function buildHistory(input: HistoryInput) {
  const { random, cohorts, semesterBefore, courseId, lecturerIds, demoStudent, retaker, improvers, strugglingId } =
    input;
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

  const classOf = new Map<string, string>();
  const classKey = (code: string, semesterId: string) => `${code} ${semesterId}`;

  for (const cohort of cohorts) {
    const coursesOf = (semester: number) =>
      // A thesis or an internship is not graded with its class. Their data is made elsewhere.
      COURSES.filter(
        ({ code, kind, semester: planned }) =>
          code.startsWith(cohort.program) && kind === "regular" && planned === semester,
      );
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
        .filter(({ id }) => id !== demoStudent.id && id !== strugglingId)
        .sort((a, b) => a.ability - b.ability)
        .slice(0, cohort.failures)
        .map(({ id }) => [id, random.pick(failable).code]),
    );

    finished.forEach((courses, index) => {
      const semester = semesterBefore(cohort.semester - 1 - index);
      courses.forEach((course, position) => {
        // Two cohorts of the same year share their classes.
        if (classOf.has(classKey(course.code, semester.id))) return;
        const team = lecturerIds[cohort.program];
        const id = random.id();
        classOf.set(classKey(course.code, semester.id), id);
        classes.push({
          id,
          course_id: courseId(course.code),
          semester_id: semester.id,
          lecturer_id: team[(position + index) % team.length]!,
          section: "A",
          capacity: 30,
          weight_assignment: DEFAULT_WEIGHTS.assignment,
          weight_uts: DEFAULT_WEIGHTS.uts,
          weight_uas: DEFAULT_WEIGHTS.uas,
          grades_published_at: semester.gradesPublishedAt,
        });
      });
    });

    for (const { id: studentId, ability } of people) {
      const isDemo = studentId === demoStudent.id;
      const isRetaker = studentId === retaker.id;
      const failedCode = isDemo ? demoStudent.failed : isRetaker ? retaker.code : failed.get(studentId);
      const retakenIn = (index: number) =>
        isRetaker ? (finished[index - retaker.semestersLater] ?? []).filter(({ code }) => code === retaker.code) : [];

      finished.forEach((planned, index) => {
        const semesterId = semesterBefore(cohort.semester - 1 - index).id;
        const isBad = studentId === strugglingId && index === finished.length - 1;
        const badCourse = isBad ? planned.find((course) => failable.includes(course) && course.sks === 3) : undefined;
        const retaken = retakenIn(index);
        const results = [...planned, ...retaken].map((course): Result => {
          const classId = classOf.get(classKey(course.code, semesterId));
          if (!classId) throw new Error(`No class of ${course.code} in this semester`);
          const isFailed = course === badCourse || (course.code === failedCode && !retaken.includes(course));
          if (isFailed) return { course, scores: FAILED, isFixed: true, classId };
          const isImprover = improvers.get(course.code)?.has(studentId) ?? false;
          if (isBad || isImprover || (isDemo && course.code === demoStudent.improvable)) {
            return { course, scores: BARELY_PASSED, isFixed: true, classId };
          }
          const near = (offset: number, spread: number) => clamp(ability + offset + (random.next() - 0.5) * 2 * spread);
          const scores = { assignment: near(4, 7), uts: near(-2, 11), uas: near(-1, 11) };
          const missing = 55 - finalScore(scores);
          return { course, scores: missing > 0 ? raise(scores, Math.ceil(missing)) : scores, isFixed: false, classId };
        });

        // The next semester's courses must fit the limit that these results give.
        const next = finished[index + 1];
        const nextLoad = next ? sksOf([...next, ...retakenIn(index + 1)]) : isDemo ? FULL_LOAD : sksOf(current);
        // After a bad semester the student simply takes less.
        while (!isBad && limitAfter(results) < nextLoad) {
          const lowest = results
            .filter(({ isFixed }) => !isFixed)
            .reduce((low, result) => (finalScore(result.scores) < finalScore(low.scores) ? result : low));
          lowest.scores = raise(lowest.scores, 4);
        }

        for (const { classId, scores } of results) {
          const enrollmentId = random.id();
          const final = finalScore(scores);
          const { letter, points } = gradeFor(final);
          enrollments.push({ id: enrollmentId, student_id: studentId, class_id: classId });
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
