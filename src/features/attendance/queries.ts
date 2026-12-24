import "server-only";

import { cache } from "react";

import type { SessionState } from "@/lib/academic/session-strip";
import { createServerSupabase } from "@/lib/supabase/server";

import type { Mark } from "./types";

type Answer<T> = { data: T | null; error: { code: string } | null };

/** Row Level Security already limits every read. A failed read shows the error page. */
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read attendance: ${error?.code ?? "empty"}`);
  return data;
}

export async function getMarks(sessionId: string): Promise<Mark[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase.from("attendance").select("student_id, status, checked_in_at").eq("session_id", sessionId),
  ).map((row) => ({ studentId: row.student_id, status: row.status, checkedInAt: row.checked_in_at }));
}

export async function getWindow(sessionId: string): Promise<{ closedAt: string | null } | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("attendance_windows")
    .select("closed_at")
    .eq("session_id", sessionId)
    .maybeSingle();
  if (error) throw new Error(`Could not read attendance: ${error.code}`);
  return data && { closedAt: data.closed_at };
}

/**
 * What the session strips show, by session. Students see their own status. Lecturers and admins see
 * which sessions have a finished list.
 */
export const getSessionStates = cache(
  async (role: "student" | "lecturer" | "admin", classIds: string): Promise<Map<string, SessionState>> => {
    if (!classIds) return new Map();
    const supabase = await createServerSupabase();
    const ids = classIds.split(",");
    if (role === "student") {
      const rows = read(
        await supabase
          .from("attendance")
          .select("session_id, status, class_sessions!inner(class_id)")
          .in("class_sessions.class_id", ids),
      );
      return new Map(rows.map((row) => [row.session_id, row.status]));
    }
    const rows = read(
      await supabase
        .from("attendance_windows")
        .select("session_id, class_sessions!inner(class_id)")
        .in("class_sessions.class_id", ids)
        .not("closed_at", "is", null),
    );
    return new Map(rows.map((row) => [row.session_id, "recorded"]));
  },
);

export type Counts = Record<Mark["status"], number>;

/** How many students had each status, by session. */
export async function getCounts(classId: string): Promise<Map<string, Counts>> {
  const supabase = await createServerSupabase();
  const counts = new Map<string, Counts>();
  // A class of 40 with 16 sessions has 640 rows, below the limit of 1000 for one answer.
  const rows = read(
    await supabase
      .from("attendance")
      .select("session_id, status, class_sessions!inner(class_id)")
      .eq("class_sessions.class_id", classId),
  );
  for (const { session_id, status } of rows) {
    const entry = counts.get(session_id) ?? { present: 0, late: 0, excused: 0, absent: 0 };
    entry[status] += 1;
    counts.set(session_id, entry);
  }
  return counts;
}
