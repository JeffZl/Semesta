import type { AttendanceStatus } from "@/lib/academic/session-strip";

/** One student on the list of a session. */
export type Mark = { studentId: string; status: AttendanceStatus; checkedInAt: string | null };
export type AttendanceState = "none" | "open" | "closed";

/** What the lecturer's screen asks for every two seconds. */
export type LiveAnswer = {
  isOpen: boolean;
  marks: Mark[];
  /** The code of now and the one after it, so the screen changes on time even on a slow connection. */
  codes: { code: string; startsIn: number; endsIn: number }[];
};
