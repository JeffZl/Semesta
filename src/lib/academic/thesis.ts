import { gradeFor, isPassed } from "./grades";

export const THESIS_MIN_MEETINGS = 8;
/** Supervisors together count 40%, and each of the two examiners 30%. */
const SUPERVISOR_WEIGHT = 40;
const EXAMINER_WEIGHT = 30;
export const EXAMINER_COUNT = 2;
export const MAX_SUPERVISORS = 2;

export const THESIS_STATUSES = [
  "submitted",
  "returned",
  "guidance",
  "defense",
  "revision",
  "final",
  "finished",
] as const;
export type ThesisStatus = (typeof THESIS_STATUSES)[number];
export type DefenseResult = "failed" | "passed" | "revisions";

/** The score of a sidang with two decimals, or null while someone has not scored yet. */
export function defenseScore(
  supervisors: readonly (number | null)[],
  examiners: readonly (number | null)[],
): number | null {
  if (supervisors.length === 0 || examiners.length !== EXAMINER_COUNT) return null;
  if ([...supervisors, ...examiners].some((score) => score === null)) return null;
  // Whole hundredths first, so 84.995 is not lost to rounding inside the computer.
  const sum = (scores: readonly (number | null)[]) =>
    scores.reduce<number>((total, score) => total + Math.round(score! * 100), 0);
  const total = (sum(supervisors) * SUPERVISOR_WEIGHT) / supervisors.length + sum(examiners) * EXAMINER_WEIGHT;
  return Math.round(total / 100) / 100;
}

/** Below C, the student needs another sidang. Otherwise the panel chooses between the other two. */
export const possibleResults = (score: number): readonly DefenseResult[] =>
  isPassed(gradeFor(score).points) ? ["passed", "revisions"] : ["failed"];

/** What the timeline needs to know. */
export type ThesisFacts = {
  status: ThesisStatus;
  isSeminarPassed: boolean;
  confirmedMeetings: number;
  supervisors: number;
  approvals: number;
  /** The latest sidang, if there is one. */
  defense: { startsAt: string; result: DefenseResult | null; missingScores: number } | null;
  hasFinalFile: boolean;
};

export type DefenseNeed =
  | { code: "seminar" }
  | { code: "meetings"; have: number; need: number }
  | { code: "approvals"; have: number; need: number };

/** What is still missing before the student can sign up for the sidang. */
export function defenseNeeds(facts: ThesisFacts): DefenseNeed[] {
  const needs: DefenseNeed[] = [];
  if (facts.confirmedMeetings < THESIS_MIN_MEETINGS) {
    needs.push({ code: "meetings", have: facts.confirmedMeetings, need: THESIS_MIN_MEETINGS });
  }
  if (!facts.isSeminarPassed) needs.push({ code: "seminar" });
  if (facts.approvals < facts.supervisors) {
    needs.push({ code: "approvals", have: facts.approvals, need: facts.supervisors });
  }
  return needs;
}

export const THESIS_STEPS = ["title", "guidance", "seminar", "registration", "defense", "revision", "final"] as const;
export type ThesisStep = (typeof THESIS_STEPS)[number];
export type StepState = "done" | "current" | "upcoming";

const AFTER_GUIDANCE: readonly ThesisStatus[] = ["defense", "revision", "final", "finished"];
const AFTER_DEFENSE: readonly ThesisStatus[] = ["revision", "final", "finished"];

/** Every step with its state. The first step that is not done is the current one. Null is a thesis without a title. */
export function thesisSteps(facts: ThesisFacts | null): { step: ThesisStep; state: StepState }[] {
  const isDone: Record<ThesisStep, boolean> = {
    title: facts !== null && facts.status !== "submitted" && facts.status !== "returned",
    guidance: facts !== null && facts.confirmedMeetings >= THESIS_MIN_MEETINGS,
    seminar: facts?.isSeminarPassed ?? false,
    registration: facts !== null && AFTER_GUIDANCE.includes(facts.status),
    defense: facts !== null && AFTER_DEFENSE.includes(facts.status),
    revision: facts !== null && (facts.status === "final" || facts.status === "finished"),
    final: facts?.status === "finished",
  };
  const current = THESIS_STEPS.find((step) => !isDone[step]);
  return THESIS_STEPS.map((step) => ({
    step,
    state: isDone[step] ? "done" : step === current ? "current" : "upcoming",
  }));
}

/** What has to happen next. The text says who does it. */
export type NextAction =
  | "submit_title"
  | "wait_title"
  | "change_title"
  | "meet"
  | "register"
  | "wait_schedule"
  | "wait_schedule_again"
  | "attend"
  | "wait_result"
  | "revise"
  | "upload_final"
  | "wait_grade"
  | "finished";

export function nextAction(facts: ThesisFacts | null, now: Date): NextAction {
  if (!facts) return "submit_title";
  switch (facts.status) {
    case "submitted":
      return "wait_title";
    case "returned":
      return "change_title";
    case "guidance":
      return defenseNeeds(facts).length > 0 ? "meet" : "register";
    case "defense":
      if (!facts.defense) return "wait_schedule";
      if (facts.defense.result === "failed") return "wait_schedule_again";
      return new Date(facts.defense.startsAt) > now ? "attend" : "wait_result";
    case "revision":
      return "revise";
    case "final":
      return facts.hasFinalFile ? "wait_grade" : "upload_final";
    case "finished":
      return "finished";
  }
}

/** What a lecturer is on this thesis. One person can be several things. */
export type ThesisDuty = {
  isCoordinator: boolean;
  isSupervisor: boolean;
  /** Whether they, as a supervisor, already agreed to the sidang. */
  hasApproved: boolean;
  /** Meetings that wait for this lecturer. */
  waitingMeetings: number;
  needsMyScore: boolean;
};

export type LecturerTask =
  "review_title" | "confirm_meetings" | "approve_defense" | "score" | "decide" | "confirm_revisions" | "publish";

/** Everything that waits for this lecturer now. */
export function lecturerTasks(facts: ThesisFacts, duty: ThesisDuty, now: Date): LecturerTask[] {
  const { status, defense } = facts;
  const hasStarted =
    status === "defense" && defense !== null && defense.result === null && new Date(defense.startsAt) <= now;
  const needsOnlyApproval = defenseNeeds(facts).every(({ code }) => code === "approvals");
  const tasks: [LecturerTask, boolean][] = [
    ["review_title", duty.isCoordinator && status === "submitted"],
    ["confirm_meetings", duty.waitingMeetings > 0],
    ["approve_defense", duty.isSupervisor && status === "guidance" && !duty.hasApproved && needsOnlyApproval],
    ["score", hasStarted && duty.needsMyScore],
    ["decide", hasStarted && duty.isSupervisor && defense.missingScores === 0],
    ["confirm_revisions", duty.isSupervisor && status === "revision"],
    ["publish", duty.isCoordinator && status === "final" && facts.hasFinalFile],
  ];
  return tasks.filter(([, isWaiting]) => isWaiting).map(([task]) => task);
}

/** Whether an admin has to plan a sidang. */
export const needsSchedule = ({ status, defense }: ThesisFacts): boolean =>
  status === "defense" && (defense === null || defense.result === "failed");
