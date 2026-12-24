"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createAttendanceCode } from "@/lib/attendance/qr-code";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

import { checkInWithCode, type CheckInResult } from "./check-in";
import { toAttendanceError, type AttendanceResult } from "./errors";

const fail = (value: unknown) => ({ ok: false as const, code: toAttendanceError(value) });
const signedInAs = async (...roles: Role[]) => {
  const profile = await getProfile();
  return profile && roles.includes(profile.role) ? profile : null;
};
const isId = (value: unknown): value is string => z.uuid().safeParse(value).success;
const done = (): AttendanceResult => {
  revalidatePath("/", "layout");
  return { ok: true };
};

/** The database checks that the class belongs to the lecturer, and the time. */
export async function openAttendance(sessionId: string): Promise<AttendanceResult> {
  if (!(await signedInAs("lecturer")) || !isId(sessionId)) return fail("not_allowed");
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
  const profile = await signedInAs("student");
  if (!profile) return fail("not_allowed");
  // No QR code of ours is this long.
  if (typeof code !== "string" || code.length > 200) return fail("invalid_code");
  return checkInWithCode(code, profile.id);
}

/** Lets one person try attendance without a second device. Only the camera is skipped. */
export async function simulateScan(): Promise<CheckInResult> {
  const profile = await signedInAs("student");
  if (!profile || !env.isDemoMode()) return fail("not_allowed");

  const now = new Date();
  const supabase = await createServerSupabase();
  // Row Level Security limits this to the student's own classes.
  const { data, error } = await supabase
    .from("attendance_windows")
    .select("session_id, class_sessions!inner(ends_at)")
    .is("closed_at", null)
    .gt("class_sessions.ends_at", now.toISOString())
    .order("opened_at", { ascending: false })
    .limit(1);
  if (error) return fail("unavailable");
  const sessionId = data[0]?.session_id;
  if (!sessionId) return fail("nothing_open");
  return checkInWithCode(createAttendanceCode(sessionId, now, env.attendanceQrSecret()).code, profile.id);
}
