/** What a student sees next to an assignment. */
export type SubmissionState =
  "open" | "due_today" | "late_open" | "missing" | "submitted" | "submitted_late" | "scored";

export type AssignmentTiming = {
  dueAt: string;
  allowLate: boolean;
  submittedAt: string | null;
  scoresPublishedAt: string | null;
  hasScore: boolean;
};

const DAY = 24 * 60 * 60 * 1000;

export const isLate = (submittedAt: string, dueAt: string): boolean => Date.parse(submittedAt) > Date.parse(dueAt);
export const isPastDue = (dueAt: string, now: Date): boolean => now.getTime() > Date.parse(dueAt);

export function submissionState(
  { dueAt, allowLate, submittedAt, scoresPublishedAt, hasScore }: AssignmentTiming,
  now: Date,
  isToday: (moment: string) => boolean,
): SubmissionState {
  if (submittedAt) {
    if (scoresPublishedAt && hasScore) return "scored";
    return isLate(submittedAt, dueAt) ? "submitted_late" : "submitted";
  }
  if (!isPastDue(dueAt, now)) return isToday(dueAt) ? "due_today" : "open";
  return allowLate && !scoresPublishedAt ? "late_open" : "missing";
}

/** Work can be replaced until the deadline. After it, only a first late file counts. */
export function canSubmit(
  { dueAt, allowLate, submittedAt, scoresPublishedAt }: Omit<AssignmentTiming, "hasScore">,
  now: Date,
): boolean {
  if (scoresPublishedAt) return false;
  return !isPastDue(dueAt, now) || (allowLate && !submittedAt);
}

/** Still to hand in within the next days, or already late but still accepted. */
export const isTaskDueSoon = (assignment: AssignmentTiming, now: Date, days: number): boolean =>
  !assignment.submittedAt && canSubmit(assignment, now) && Date.parse(assignment.dueAt) - now.getTime() <= days * DAY;
