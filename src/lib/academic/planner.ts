import {
  bestAttempts,
  cumulativeGpa,
  GRADE_SCALE,
  isPassed,
  passedSks,
  previousGpa,
  semesterGpa,
  type Attempt,
  type Letter,
} from "./grades";
import { INTERNSHIP_MIN_SKS, isInternship } from "./internship";
import { courseStanding, sksLimit, THESIS_MIN_GPA, THESIS_MIN_SKS, type CourseKind } from "./krs";
import type { RegularTerm, Term } from "./semester";

/** A program takes eight semesters. A plan can go on until the last one a student may take. */
export const NORMAL_SEMESTERS = 8;
export const LAST_SEMESTER = 14;

export type PlanCourse = {
  id: string;
  sks: number;
  isRequired: boolean;
  kind: CourseKind;
  recommendedSemester: number;
  requires: readonly string[];
};

/** Without an expected grade, the course counts as passed for the courses after it. */
export type PlanEntry = { courseId: string; semester: number; expected: Letter | null };

export type PlanFacts = {
  courses: readonly PlanCourse[];
  /** Published results only. */
  attempts: readonly Attempt[];
  /** What the student takes now. Empty while their KRS is not approved. */
  current: {
    semester: number;
    courseIds: readonly string[];
    /** In a semester antara. It has the number of the genap before it, and does not change the next limit. */
    isShort?: boolean;
  };
  /** The first semester that can still be planned. */
  from: number;
};

export type PlanProblem =
  | { code: "not_offered" }
  | { code: "prerequisite_missing"; courseIds: string[] }
  | { code: "thesis_requirements" }
  | { code: "internship_requirements"; need: number };

/** Sorts after every real date, so an expected result always comes later than a published one. */
const AFTER_EVERY_DATE = "~";

/** Semesters of study count from 1, and everybody starts in ganjil. */
export const termOfSemester = (semester: number): RegularTerm => (semester % 2 === 1 ? "ganjil" : "genap");

/** Regular courses come back once a year. The thesis and internships have a class in every semester. */
export const isOfferedIn = (course: Pick<PlanCourse, "kind" | "recommendedSemester">, semester: number): boolean =>
  course.kind !== "regular" || termOfSemester(course.recommendedSemester) === termOfSemester(semester);

const pointsOf = (letter: Letter) => GRADE_SCALE.find((grade) => grade.letter === letter)!.points;

/**
 * The plan next to what is true today. Courses taken now are always in it, and whatever is in the past,
 * already passed, or not in the program is left out.
 */
export function currentPlan(saved: readonly PlanEntry[], { courses, attempts, current, from }: PlanFacts): PlanEntry[] {
  const taking = current.courseIds.map((courseId): PlanEntry => {
    const entry = saved.find((item) => item.courseId === courseId && item.semester === current.semester);
    return { courseId, semester: current.semester, expected: entry?.expected ?? null };
  });
  const later = saved.filter(({ courseId, semester }) => {
    const course = courses.find(({ id }) => id === courseId);
    return (
      course !== undefined &&
      semester >= from &&
      semester <= LAST_SEMESTER &&
      !current.courseIds.includes(courseId) &&
      courseStanding({ courseId, isRequired: course.isRequired }, attempts) !== "passed"
    );
  });
  return [...taking, ...later];
}

export type PlannedSemester = {
  semester: number;
  term: Term;
  /** Taken now, so its courses can no longer be changed here. */
  isCurrent: boolean;
  courses: { course: PlanCourse; expected: Letter | null; problems: PlanProblem[] }[];
  sks: number;
  limit: number;
  /** From the expected grades that are filled in. Null while there are none. */
  gpa: number | null;
  cumulativeGpa: number | null;
  /** How many courses have an expected grade. */
  filled: number;
};

export type Projection = {
  semesters: PlannedSemester[];
  /** SKS passed at the end, if everything goes as planned. */
  sks: number;
  cumulativeGpa: number | null;
  /** Required courses that are not passed, taken now, or planned, and those with an expected D or E. */
  missing: string[];
};

/** Goes through the plan one semester after another. `plan` comes from `currentPlan`. */
export function projectPlan(plan: readonly PlanEntry[], { courses, attempts, current, from }: PlanFacts): Projection {
  const byId = new Map(courses.map((course) => [course.id, course]));
  const last = Math.min(LAST_SEMESTER, Math.max(NORMAL_SEMESTERS, from, ...plan.map(({ semester }) => semester)));
  const numbers = Array.from({ length: Math.max(0, last - from + 1) }, (_, index) => from + index);
  if (current.courseIds.length > 0) numbers.unshift(current.semester);

  // Real results first. Then every semester adds what it is expected to bring.
  const results: Attempt[] = [...attempts];
  const assumed = new Set<string>();
  let nextLimit = sksLimit(previousGpa(attempts, AFTER_EVERY_DATE));

  const isDone = (courseId: string) =>
    assumed.has(courseId) || isPassed(bestAttempts(results).get(courseId)?.points ?? 0);
  const doneSks = () => {
    const best = bestAttempts(results);
    return [...assumed]
      .filter((courseId) => !isPassed(best.get(courseId)?.points ?? 0))
      .reduce((sum, courseId) => sum + byId.get(courseId)!.sks, passedSks(results));
  };
  const problemsOf = (course: PlanCourse, semester: number): PlanProblem[] => {
    const problems: PlanProblem[] = [];
    if (!isOfferedIn(course, semester)) problems.push({ code: "not_offered" });
    const missing = course.requires.filter((courseId) => !isDone(courseId));
    if (missing.length > 0) problems.push({ code: "prerequisite_missing", courseIds: missing });
    if (
      course.kind === "thesis" &&
      (doneSks() < THESIS_MIN_SKS || (cumulativeGpa(results) ?? THESIS_MIN_GPA) < THESIS_MIN_GPA)
    ) {
      problems.push({ code: "thesis_requirements" });
    }
    if (isInternship(course.kind) && doneSks() < INTERNSHIP_MIN_SKS[course.kind]) {
      problems.push({ code: "internship_requirements", need: INTERNSHIP_MIN_SKS[course.kind] });
    }
    return problems;
  };

  const semesters = numbers.map((semester): PlannedSemester => {
    const isCurrent = semester < from;
    // In the order of the program, so a course does not jump when another one changes.
    const own = courses.flatMap((course) => {
      const entry = plan.find((item) => item.courseId === course.id && item.semester === semester);
      return entry ? [{ course, expected: entry.expected }] : [];
    });
    // Before this semester's own results are added: a course cannot prepare for another one beside it.
    const rows = own.map((row) => ({ ...row, problems: isCurrent ? [] : problemsOf(row.course, semester) }));
    const limit = nextLimit;

    const startsOn = `${AFTER_EVERY_DATE}${String(semester).padStart(2, "0")}`;
    for (const { course, expected } of own) {
      if (expected === null) assumed.add(course.id);
      else {
        const { id: courseId, sks } = course;
        results.push({ courseId, sks, points: pointsOf(expected), semesterStartsOn: startsOn });
      }
    }
    const filled = own.filter(({ expected }) => expected !== null).length;
    const gpa = semesterGpa(results, startsOn);
    // Half a semester of expected grades says too little about the next limit.
    if (gpa !== null && filled === own.length && !(isCurrent && current.isShort)) nextLimit = sksLimit(gpa);
    return {
      semester,
      term: isCurrent && current.isShort ? "antara" : termOfSemester(semester),
      isCurrent,
      courses: rows,
      sks: own.reduce((sum, { course }) => sum + course.sks, 0),
      limit,
      gpa,
      cumulativeGpa: filled > 0 ? cumulativeGpa(results) : null,
      filled,
    };
  });

  return {
    semesters,
    sks: doneSks(),
    cumulativeGpa: cumulativeGpa(results),
    missing: courses.filter(({ id, isRequired }) => isRequired && !isDone(id)).map(({ id }) => id),
  };
}

/** Courses that can be added to a semester: failed ones first, then by the semester they belong to. */
export function plannableCourses(
  plan: readonly PlanEntry[],
  { courses, attempts }: Pick<PlanFacts, "courses" | "attempts">,
): PlanCourse[] {
  const rank = (course: PlanCourse) => {
    const standing = courseStanding({ courseId: course.id, isRequired: course.isRequired }, attempts);
    if (standing === "passed") return null;
    return standing === "new" ? 1 : standing === "can_improve" ? 2 : 0;
  };
  return courses
    .filter(({ id }) => !plan.some(({ courseId }) => courseId === id))
    .flatMap((course) => {
      const order = rank(course);
      return order === null ? [] : [{ course, order }];
    })
    .toSorted((a, b) => a.order - b.order || a.course.recommendedSemester - b.course.recommendedSemester)
    .map(({ course }) => course);
}
