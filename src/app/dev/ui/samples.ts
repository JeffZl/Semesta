import { SESSION_COUNT, sessionType, type SessionCell, type SessionState } from "@/lib/academic/session-strip";

const CODES: Record<string, SessionState> = {
  P: "present",
  L: "late",
  E: "excused",
  A: "absent",
  "?": "unrecorded",
  x: "cancelled",
  ".": "upcoming",
};

/** One character per session, so a sample can be read at a glance. */
function strip(pattern: string, today?: number): SessionCell[] {
  if (pattern.length !== SESSION_COUNT) throw new Error(`Expected ${SESSION_COUNT} sessions: ${pattern}`);
  return [...pattern].map((code, index) => ({
    number: index + 1,
    type: sessionType(index + 1),
    state: CODES[code] ?? "upcoming",
    isToday: index + 1 === today,
  }));
}

export const SAMPLES = {
  midSemester: strip("PPLPEPAPPP......", 11),
  finished: strip("PPPLPPPPPEPPAPPP"),
  notStarted: strip("................"),
  withCancelled: strip("PPxP?PPP........", 9),
};
