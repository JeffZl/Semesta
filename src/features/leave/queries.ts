import "server-only";

import type { Json, Tables } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

export type LeaveRequest = {
  id: string;
  sessionId: string;
  studentId: string;
  reason: string;
  status: Tables<"leave_requests">["status"];
  note: string | null;
  createdAt: string;
};
export type LeaveToReview = LeaveRequest & {
  studentName: string;
  course: Json;
  section: string;
  number: number;
  startsAt: string;
};

const COLUMNS = "id, session_id, student_id, reason, status, note, created_at" as const;
type Row = Pick<
  Tables<"leave_requests">,
  "id" | "session_id" | "student_id" | "reason" | "status" | "note" | "created_at"
>;
const toRequest = (row: Row): LeaveRequest => ({
  id: row.id,
  sessionId: row.session_id,
  studentId: row.student_id,
  reason: row.reason,
  status: row.status,
  note: row.note,
  createdAt: row.created_at,
});

/** The student's own requests in one class. The newest first. */
export async function getOwnLeave(classId: string): Promise<LeaveRequest[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("leave_requests")
    .select(`${COLUMNS}, class_sessions!inner(class_id)`)
    .eq("class_sessions.class_id", classId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not read leave requests: ${error.code}`);
  return data.map(toRequest);
}

/** Requests in the lecturer's classes, limited by Row Level Security. */
export async function getLeaveToReview(isWaiting: boolean): Promise<LeaveToReview[]> {
  const supabase = await createServerSupabase();
  const query = supabase
    .from("leave_requests")
    .select(
      `${COLUMNS}, students(profile_id), class_sessions(number, starts_at, class_id, classes(section, courses(name)))`,
    );
  const { data, error } = await (
    isWaiting
      ? query.eq("status", "pending").order("created_at")
      : query.neq("status", "pending").order("reviewed_at", { ascending: false })
  ).limit(isWaiting ? 200 : 20);
  if (error) throw new Error(`Could not read leave requests: ${error.code}`);

  // Names come from the function that also decides who may see them.
  const classIds = [...new Set(data.map((row) => row.class_sessions.class_id))];
  const people = await Promise.all(classIds.map((id) => supabase.rpc("class_people", { p_class_id: id })));
  const names = new Map(people.flatMap((result) => (result.data ?? []).map((row) => [row.student_id, row.full_name])));
  return data.map((row) => ({
    ...toRequest(row),
    studentName: names.get(row.student_id) ?? "",
    course: row.class_sessions.classes.courses.name,
    section: row.class_sessions.classes.section,
    number: row.class_sessions.number,
    startsAt: row.class_sessions.starts_at,
  }));
}

export async function countWaitingLeave(): Promise<number> {
  const supabase = await createServerSupabase();
  const { count, error } = await supabase
    .from("leave_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) throw new Error(`Could not count leave requests: ${error.code}`);
  return count ?? 0;
}
