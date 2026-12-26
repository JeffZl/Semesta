import type { AttendanceStatus } from "@/lib/academic/session-strip";

/** One student on the list of a session. */
export type Mark = { studentId: string; status: AttendanceStatus; checkedInAt: string | null };
export type AttendanceState = "none" | "open" | "closed";

/** What a screen with a QR code asks for every two seconds. */
export type LiveAnswer<Item> = {
  isOpen: boolean;
  marks: Item[];
  /** The code of now and the one after it, so the screen changes on time even on a slow connection. */
  codes: { code: string; startsIn: number; endsIn: number }[];
};

/** Where someone came from to scan. Without one it is a class. */
export type ScanTarget = { kind: "event" | "ceremony" | "orientation"; id: string };
