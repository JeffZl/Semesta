import { MAX_ABSENCES } from "./attendance";

/** What the database knows about one student in one class. */
export type StudentFacts = {
  absences: number;
  /** Assignments past the deadline without a file. */
  missing: number;
  /** Average of the published assignment scores. */
  averageScore: number | null;
  scoreCount: number;
};

export type AttentionReason =
  | { code: "absences"; count: number; limit: number }
  | { code: "missing"; count: number }
  | { code: "low_score"; average: number };

const WORRYING_ABSENCES = 2;
const WORRYING_MISSING = 2;
const LOW_AVERAGE = 55;
/** One bad score says little. */
const SCORES_NEEDED = 2;
/** Never draw a chart from one session. */
const SESSIONS_NEEDED = 2;

/** Why a student needs attention. Plain rules, so the lecturer always sees the exact reason. */
export function attentionReasons(facts: StudentFacts): AttentionReason[] {
  const reasons: AttentionReason[] = [];
  if (facts.absences >= WORRYING_ABSENCES) {
    reasons.push({ code: "absences", count: facts.absences, limit: MAX_ABSENCES });
  }
  if (facts.missing >= WORRYING_MISSING) reasons.push({ code: "missing", count: facts.missing });
  if (facts.scoreCount >= SCORES_NEEDED && facts.averageScore !== null && facts.averageScore < LOW_AVERAGE) {
    reasons.push({ code: "low_score", average: facts.averageScore });
  }
  return reasons;
}

export const hasEnoughSessions = (recorded: number): boolean => recorded >= SESSIONS_NEEDED;

/** A share from 0 to 100 without decimals, or null when there is nothing to divide by. */
export const percent = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part / whole) * 100);
