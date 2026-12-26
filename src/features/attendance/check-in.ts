import "server-only";

import { verifyCode } from "@/lib/attendance/qr-code";
import type { AttendanceStatus } from "@/lib/academic/session-strip";
import type { Role } from "@/lib/auth/roles";
import { env } from "@/lib/env";
import type { Json } from "@/lib/supabase/database.types";
import { createServiceSupabase } from "@/lib/supabase/service";

import { toAttendanceError, type AttendanceError } from "./errors";

export type CheckInResult =
  | {
      ok: true;
      kind: "attendance";
      status: AttendanceStatus;
      isNew: boolean;
      checkedInAt: string | null;
      course: Json;
      section: string;
      number: number;
    }
  | { ok: true; kind: "event"; status: "present"; isNew: boolean; checkedInAt: string; title: string }
  | { ok: true; kind: "ceremony"; status: "present"; isNew: boolean; checkedInAt: string; seat: number }
  | {
      ok: true;
      kind: "orientation";
      status: "present";
      isNew: boolean;
      checkedInAt: string;
      title: string;
      hasCertificate: boolean;
    }
  | { ok: false; code: AttendanceError };

type Person = { id: string; role: Role };

/**
 * The only way to check in, for a class, an event, a wisuda, and the PKKMB. The signature and its time are checked here, and
 * the database checks the rest. A simulated scan goes through the same function.
 */
export async function checkInWithCode(code: string, person: Person, now = new Date()): Promise<CheckInResult> {
  const checked = verifyCode(code, now, env.attendanceQrSecret());
  if (!checked.ok) return { ok: false, code: checked.reason };
  if (checked.kind === "event") return checkInToEvent(checked.id, person.id);
  if (checked.kind === "ceremony") return checkInToCeremony(checked.id, person.id);
  if (checked.kind === "orientation") return checkInToOrientation(checked.id, person.id);
  return person.role === "student" ? checkInToClass(checked.id, person.id) : { ok: false, code: "students_only" };
}

/** The database checks the enrollment and that attendance is open. */
async function checkInToClass(sessionId: string, profileId: string): Promise<CheckInResult> {
  const service = createServiceSupabase();
  const [recorded, session] = await Promise.all([
    service.rpc("record_check_in", { p_session_id: sessionId, p_profile_id: profileId }),
    service.from("class_sessions").select("number, classes(section, courses(name))").eq("id", sessionId).maybeSingle(),
  ]);
  const row = recorded.data?.[0];
  if (recorded.error || !row || !session.data) {
    return { ok: false, code: toAttendanceError(recorded.error?.message) };
  }
  return {
    ok: true,
    kind: "attendance",
    status: row.status,
    isNew: row.is_new,
    checkedInAt: row.checked_in_at,
    course: session.data.classes.courses.name,
    section: session.data.classes.section,
    number: session.data.number,
  };
}

/** The database checks the registration and the time of the event. */
async function checkInToEvent(eventId: string, profileId: string): Promise<CheckInResult> {
  const service = createServiceSupabase();
  const [recorded, event] = await Promise.all([
    service.rpc("record_event_check_in", { p_event_id: eventId, p_profile_id: profileId }),
    service.from("events").select("title").eq("id", eventId).maybeSingle(),
  ]);
  const row = recorded.data?.[0];
  if (recorded.error || !row || !event.data) {
    return { ok: false, code: toAttendanceError(recorded.error?.message) };
  }
  return {
    ok: true,
    kind: "event",
    status: "present",
    isNew: row.is_new,
    checkedInAt: row.checked_in_at,
    title: event.data.title,
  };
}

/** The database checks the seat and the time of the wisuda. */
async function checkInToCeremony(ceremonyId: string, profileId: string): Promise<CheckInResult> {
  const { data, error } = await createServiceSupabase().rpc("record_ceremony_check_in", {
    p_ceremony_id: ceremonyId,
    p_profile_id: profileId,
  });
  const row = data?.[0];
  if (error || !row) {
    return { ok: false, code: toAttendanceError(error?.message === "not_registered" ? "no_seat" : error?.message) };
  }
  return {
    ok: true,
    kind: "ceremony",
    status: "present",
    isNew: row.is_new,
    checkedInAt: row.checked_in_at,
    seat: row.seat_number,
  };
}

/** The database checks that this is a first-year student, and the time of the day. */
async function checkInToOrientation(dayId: string, profileId: string): Promise<CheckInResult> {
  const service = createServiceSupabase();
  const [recorded, day] = await Promise.all([
    service.rpc("record_orientation_check_in", { p_day_id: dayId, p_profile_id: profileId }),
    service.from("orientation_days").select("title").eq("id", dayId).maybeSingle(),
  ]);
  const row = recorded.data?.[0];
  if (recorded.error || !row || !day.data) return { ok: false, code: toAttendanceError(recorded.error?.message) };
  return {
    ok: true,
    kind: "orientation",
    status: "present",
    isNew: row.is_new,
    checkedInAt: row.checked_in_at,
    title: day.data.title,
    hasCertificate: row.has_certificate,
  };
}
