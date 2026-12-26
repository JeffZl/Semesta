"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { notAssisted } from "@/features/schedule/queries";
import { createCode } from "@/lib/attendance/qr-code";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

import { checkInWithCode, type CheckInResult } from "./check-in";
import { toAttendanceError, type AttendanceResult } from "./errors";
import type { ScanTarget } from "./types";

const fail = (value: unknown) => ({ ok: false as const, code: toAttendanceError(value) });
const signedInAs = async (...roles: Role[]) => {
  const profile = await getProfile();
  return profile && roles.includes(profile.role) ? profile : null;
};
const isId = (value: unknown): value is string => z.uuid().safeParse(value).success;
const done = (): AttendanceResult => {
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
};

/** Also for an assistant of the class. The database checks who it is, and the time. */
export async function openAttendance(sessionId: string): Promise<AttendanceResult> {
  if (!(await signedInAs("lecturer", "student")) || !isId(sessionId)) return fail("not_allowed");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("open_attendance", { p_session_id: sessionId });
  return error ? fail(error.message) : done();
}

export async function closeAttendance(sessionId: string): Promise<AttendanceResult> {
  if (!(await signedInAs("lecturer")) || !isId(sessionId)) return fail("not_allowed");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("close_attendance", { p_session_id: sessionId });
  return error ? fail(error.message) : done();
}

const correction = z.object({
  sessionId: z.uuid({ error: "not_allowed" }),
  studentId: z.uuid({ error: "not_allowed" }),
  status: z.enum(["present", "late", "excused", "absent"], { error: "not_allowed" }),
  reason: z.string().trim().max(300, { error: "reason_required" }),
});

export async function correctAttendance(input: unknown): Promise<AttendanceResult> {
  if (!(await signedInAs("lecturer", "admin"))) return fail("not_allowed");
  const parsed = correction.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("correct_attendance", {
    p_session_id: parsed.data.sessionId,
    p_student_id: parsed.data.studentId,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason,
  });
  return error ? fail(error.message) : done();
}

export async function checkIn(code: string): Promise<CheckInResult> {
  const profile = await signedInAs("student", "lecturer");
  if (!profile) return fail("not_allowed");
  // No QR code of ours is this long.
  if (typeof code !== "string" || code.length > 200) return fail("invalid_code");
  return checkInWithCode(code, profile);
}

/**
 * Lets one person try a check-in without a second device. Only the camera is skipped. With an event, a wisuda,
 * or a day of the PKKMB it is a code of that one, and otherwise a code of the class that is open now.
 */
export async function simulateScan(target?: ScanTarget): Promise<CheckInResult> {
  const profile = await signedInAs("student", "lecturer");
  if (!profile || !env.isDemoMode()) return fail("not_allowed");

  const now = new Date();
  const secret = env.attendanceQrSecret();
  if (target !== undefined) {
    const parsed = z.object({ kind: z.enum(["event", "ceremony", "orientation"]), id: z.uuid() }).safeParse(target);
    if (!parsed.success) return fail("invalid_code");
    return checkInWithCode(createCode(parsed.data.kind, parsed.data.id, now, secret).code, profile);
  }
  const supabase = await createServerSupabase();
  // Row Level Security limits this to the student's own classes, and those they help as an assistant.
  const { data, error } = await supabase
    .from("attendance_windows")
    .select("session_id, class_sessions!inner(ends_at, class_id)")
    .is("closed_at", null)
    .gt("class_sessions.ends_at", now.toISOString())
    .not("class_sessions.class_id", "in", await notAssisted())
    .order("opened_at", { ascending: false })
    .limit(1);
  if (error) return fail("unavailable");
  const sessionId = data[0]?.session_id;
  if (!sessionId) return fail("nothing_open");
  return checkInWithCode(createCode("attendance", sessionId, now, secret).code, profile);
}
