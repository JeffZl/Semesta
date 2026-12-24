import "server-only";

import { verifyAttendanceCode } from "@/lib/attendance/qr-code";
import type { AttendanceStatus } from "@/lib/academic/session-strip";
import { env } from "@/lib/env";
import type { Json } from "@/lib/supabase/database.types";
import { createServiceSupabase } from "@/lib/supabase/service";

import { toAttendanceError, type AttendanceError } from "./errors";

export type CheckInResult =
  | {
      ok: true;
      status: AttendanceStatus;
      isNew: boolean;
      checkedInAt: string | null;
      course: Json;
      section: string;
      number: number;
    }
  | { ok: false; code: AttendanceError };

/**
 * The only way to check in. The signature and its time are checked here, and the database checks the
 * enrollment and that attendance is open. A simulated scan goes through the same function.
 */
export async function checkInWithCode(code: string, profileId: string, now = new Date()): Promise<CheckInResult> {
  const checked = verifyAttendanceCode(code, now, env.attendanceQrSecret());
  if (!checked.ok) return { ok: false, code: checked.reason };

  const service = createServiceSupabase();
  const [recorded, session] = await Promise.all([
    service.rpc("record_check_in", { p_session_id: checked.sessionId, p_profile_id: profileId }),
    service
      .from("class_sessions")
      .select("number, classes(section, courses(name))")
      .eq("id", checked.sessionId)
      .maybeSingle(),
  ]);
  const row = recorded.data?.[0];
  if (recorded.error || !row || !session.data) {
    return { ok: false, code: toAttendanceError(recorded.error?.message) };
  }
  return {
    ok: true,
    status: row.status,
    isNew: row.is_new,
    checkedInAt: row.checked_in_at,
    course: session.data.classes.courses.name,
    section: session.data.classes.section,
    number: session.data.number,
  };
}
