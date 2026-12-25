import type { StepState } from "./thesis";

/** Confirmed logbook entries before the report can be handed in. submit_internship_report checks the same number. */
export const LOGBOOK_MIN_ENTRIES = 8;
/** The person at the place counts 40%, and the supervising lecturer 60%. */
export const FIELD_WEIGHT = 40;
export const SUPERVISOR_WEIGHT = 100 - FIELD_WEIGHT;

export const INTERNSHIP_KINDS = ["internship", "community"] as const;
export type InternshipKind = (typeof INTERNSHIP_KINDS)[number];
/** SKS passed before the course can be taken: Kerja Praktik and Kuliah Kerja Nyata. submit_krs checks the same. */
export const INTERNSHIP_MIN_SKS: Record<InternshipKind, number> = { internship: 80, community: 100 };

export const isInternship = (kind: string): kind is InternshipKind => INTERNSHIP_KINDS.some((value) => value === kind);

export const INTERNSHIP_STATUSES = ["submitted", "returned", "active", "report", "finished"] as const;
export type InternshipStatus = (typeof INTERNSHIP_STATUSES)[number];

/** The final score with two decimals. grade_internship calculates the same. */
export function internshipScore(field: number, supervisor: number): number {
  // Whole hundredths first, so a half is not lost to rounding inside the computer.
  const hundredths = Math.round(field * 100) * FIELD_WEIGHT + Math.round(supervisor * 100) * SUPERVISOR_WEIGHT;
  return Math.round(hundredths / 100) / 100;
}

export type InternshipFacts = {
  status: InternshipStatus;
  confirmedEntries: number;
  pendingEntries: number;
};

export const INTERNSHIP_STEPS = ["place", "logbook", "report", "grade"] as const;
export type InternshipStep = (typeof INTERNSHIP_STEPS)[number];

/** Every step with its state. The first step that is not done is the current one. */
export function internshipSteps(facts: InternshipFacts): { step: InternshipStep; state: StepState }[] {
  const { status, confirmedEntries } = facts;
  const isDone: Record<InternshipStep, boolean> = {
    place: status !== "submitted" && status !== "returned",
    logbook: confirmedEntries >= LOGBOOK_MIN_ENTRIES,
    report: status === "report" || status === "finished",
    grade: status === "finished",
  };
  const current = INTERNSHIP_STEPS.find((step) => !isDone[step]);
  return INTERNSHIP_STEPS.map((step) => ({
    step,
    state: isDone[step] ? "done" : step === current ? "current" : "upcoming",
  }));
}

/** What has to happen next. The text says who does it. */
export type InternshipAction =
  "wait_place" | "change_place" | "write_logbook" | "upload_report" | "wait_grade" | "finished";

export function nextInternshipAction({ status, confirmedEntries }: InternshipFacts): InternshipAction {
  switch (status) {
    case "submitted":
      return "wait_place";
    case "returned":
      return "change_place";
    case "active":
      return confirmedEntries < LOGBOOK_MIN_ENTRIES ? "write_logbook" : "upload_report";
    case "report":
      return "wait_grade";
    case "finished":
      return "finished";
  }
}

export type InternshipTask = "review_place" | "confirm_logbook" | "grade";

/** Everything that waits for this lecturer. One person can be the coordinator and the supervisor. */
export function internshipTasks(
  { status, pendingEntries }: InternshipFacts,
  { isCoordinator, isSupervisor }: { isCoordinator: boolean; isSupervisor: boolean },
): InternshipTask[] {
  const isRunning = status === "active" || status === "report";
  const tasks: [InternshipTask, boolean][] = [
    ["review_place", isCoordinator && status === "submitted"],
    ["confirm_logbook", isSupervisor && isRunning && pendingEntries > 0],
    ["grade", isSupervisor && status === "report"],
  ];
  return tasks.filter(([, isWaiting]) => isWaiting).map(([task]) => task);
}
