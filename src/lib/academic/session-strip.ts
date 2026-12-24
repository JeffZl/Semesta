export const SESSION_COUNT = 16;
export const UTS_SESSION = 8;
export const UAS_SESSION = 16;

export type AttendanceStatus = "present" | "late" | "excused" | "absent";

/** What one cell shows. The last three have no attendance status. */
export type SessionState = AttendanceStatus | "upcoming" | "unrecorded" | "cancelled";

export type SessionType = "lecture" | "uts" | "uas";

export type SessionCell = {
  number: number;
  type: SessionType;
  state: SessionState;
  isToday: boolean;
};

const RECORDED: ReadonlySet<SessionState> = new Set(["present", "late", "excused", "absent"]);

export function sessionType(number: number): SessionType {
  if (number === UTS_SESSION) return "uts";
  if (number === UAS_SESSION) return "uas";
  return "lecture";
}

export function isRecorded(state: SessionState): state is AttendanceStatus {
  return RECORDED.has(state);
}

/**
 * Totals for the one-line summary. Only lectures count, because the 75% rule
 * covers the 14 lectures and not UTS or UAS. Late counts as attended.
 */
export function summarizeSessions(cells: readonly SessionCell[]): { attended: number; held: number } {
  const recorded = cells.filter((cell) => cell.type === "lecture" && isRecorded(cell.state));
  const attended = recorded.filter((cell) => cell.state === "present" || cell.state === "late");
  return { attended: attended.length, held: recorded.length };
}
