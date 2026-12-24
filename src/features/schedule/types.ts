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
};

/** The roles with their own timetable. */
export type ScheduleRole = "student" | "lecturer";
