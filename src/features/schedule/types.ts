import type { AttendanceState } from "@/features/attendance/types";
import type { AttendanceStatus } from "@/lib/academic/session-strip";
import type { Json } from "@/lib/supabase/database.types";

export type ScheduleEntry = {
  id: string;
  classId: string;
  course: Json;
  courseCode: string;
  section: string;
  lecturerName: string;
  number: number;
  type: "lecture" | "uts" | "uas";
  topic: string | null;
  startsAt: string;
  endsAt: string;
  mode: "onsite" | "online";
  room: string | null;
  meetingUrl: string | null;
  isCancelled: boolean;
  /** Set when the session was moved. */
  originalStartsAt: string | null;
  changeReason: string | null;
  attendance: AttendanceState;
  /** Only filled for students, with withOwnStatus. */
  ownStatus: AttendanceStatus | null;
};

/** The roles with their own timetable. */
export type ScheduleRole = "student" | "lecturer";
/** Parents see the same timetable, but there is no page behind a session for them. */
export type TimetableRole = ScheduleRole | "parent";
