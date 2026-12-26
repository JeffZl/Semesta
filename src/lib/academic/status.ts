import { cumulativeGpa, semesterSummaries, type Attempt } from "./grades";
import type { Term } from "./semester";

export const STUDENT_STATUSES = ["active", "on_leave", "inactive", "graduated", "withdrawn"] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];

/** Admins may set these. Graduating has its own page, which checks every requirement. */
export const SETTABLE_STATUSES = ["active", "on_leave", "inactive", "withdrawn"] as const;

/** Without studying there is no IPS, and the IPK stays as it was. */
const isPause = (status: StudentStatus | null) => status === "on_leave" || status === "inactive";

type Semester = { startsOn: string; term: Term; status: StudentStatus | null; sksTaken: number };

/** Every semester with its results, the oldest first. */
export function statusRows<T extends Semester>(semesters: readonly T[], attempts: readonly Attempt[]) {
  const summaries = new Map(semesterSummaries(attempts).map((row) => [row.startsOn, row]));
  let studied = 0;
  return semesters
    .toSorted((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((semester) => {
      // A semester antara is not a semester of study, so it has no number.
      const number = semester.term === "antara" ? null : (studied += 1);
      const own = isPause(semester.status) ? undefined : summaries.get(semester.startsOn);
      return {
        ...semester,
        number,
        sksTaken: isPause(semester.status) ? 0 : semester.sksTaken,
        sksPassed: own?.passedSks ?? 0,
        ips: own?.gpa ?? null,
        ipk: cumulativeGpa(attempts.filter(({ semesterStartsOn }) => semesterStartsOn <= semester.startsOn)),
      };
    });
}
export type StatusRow = ReturnType<typeof statusRows>[number];
