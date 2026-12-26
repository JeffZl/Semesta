import "server-only";

import { cache } from "react";

import { createServerSupabase } from "@/lib/supabase/server";

import type { ScheduleEntry } from "./types";

const COLUMNS = `
  id, class_id, number, type, topic, starts_at, ends_at, mode, room, meeting_url, status, original_starts_at, change_reason,
  classes!inner(section, lecturer_id, courses!inner(code, name)), attendance_windows(closed_at)
` as const;

/**
 * The classes a student helps as an assistant. Row Level Security shows them those sessions too, but they do not
 * belong in the own timetable. Empty for everyone else.
 */
export const getAssistedClasses = cache(async (): Promise<string[]> => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("assisted_classes");
  if (error) throw new Error(`Could not read the assisted classes: ${error.code}`);
  return data;
});
/** The same as a PostgREST list, to leave them out of a query. */
export const notAssisted = async () => `(${(await getAssistedClasses()).join(",")})`;

type Filter = { from: Date; to: Date; classId?: undefined } | { classId: string } | { sessionId: string };

/** Row Level Security limits this to the classes someone takes or teaches. Admins see every class. */
async function readSessions(filter: Filter): Promise<ScheduleEntry[]> {
  const supabase = await createServerSupabase();
  let query = supabase.from("class_sessions").select(COLUMNS).order("starts_at");
  if ("sessionId" in filter) query = query.eq("id", filter.sessionId);
  else if (filter.classId !== undefined) query = query.eq("class_id", filter.classId);
  else {
    // A moved session also belongs to the day it was moved away from.
    const [from, to] = [filter.from.toISOString(), filter.to.toISOString()];
    query = query
      .not("class_id", "in", await notAssisted())
      .or(
        `and(starts_at.gte.${from},starts_at.lt.${to}),and(original_starts_at.gte.${from},original_starts_at.lt.${to})`,
      );
  }

  const { data, error } = await query;
  if (error) throw new Error(`Could not read sessions: ${error.code}`);

  const names = await lecturerNames([...new Set(data.map((row) => row.classes.lecturer_id))]);
  return data.map((row) => ({
    id: row.id,
    classId: row.class_id,
    course: row.classes.courses.name,
    courseCode: row.classes.courses.code,
    section: row.classes.section,
    lecturerName: names.get(row.classes.lecturer_id) ?? "",
    number: row.number,
    type: row.type,
    topic: row.topic,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    mode: row.mode,
    room: row.room,
    meetingUrl: row.meeting_url,
    isCancelled: row.status === "cancelled",
    originalStartsAt: row.original_starts_at,
    changeReason: row.change_reason,
    attendance: row.attendance_windows ? (row.attendance_windows.closed_at ? "closed" : "open") : "none",
    ownStatus: null,
  }));
}

export async function lecturerNames(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("lecturer_directory").select("id, full_name").in("id", ids);
  if (error) throw new Error(`Could not read lecturers: ${error.code}`);
  return new Map(data.flatMap((row) => (row.id && row.full_name ? [[row.id, row.full_name] as const] : [])));
}

export const getSchedule = (from: Date, to: Date) => readSessions({ from, to });

/** Whether someone takes or teaches anything this semester. Row Level Security leaves out everyone else's. */
export async function hasOwnSessions(): Promise<boolean> {
  const semester = await getActiveSemester();
  if (!semester) return false;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("class_sessions")
    .select("id, classes!inner(semester_id)")
    .eq("classes.semester_id", semester.id)
    .not("class_id", "in", await notAssisted())
    .limit(1);
  if (error) throw new Error(`Could not read sessions: ${error.code}`);
  return data.length > 0;
}

/** The same entries with the student's own attendance. */
export async function withOwnStatus(entries: ScheduleEntry[]): Promise<ScheduleEntry[]> {
  const started = entries.filter((entry) => entry.attendance !== "none").map(({ id }) => id);
  if (started.length === 0) return entries;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("attendance").select("session_id, status").in("session_id", started);
  if (error) throw new Error(`Could not read attendance: ${error.code}`);
  const statuses = new Map(data.map((row) => [row.session_id, row.status]));
  return entries.map((entry) => ({ ...entry, ownStatus: statuses.get(entry.id) ?? null }));
}
export const getClassSessions = (classId: string) => readSessions({ classId });

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const getSession = cache(async (sessionId: string): Promise<ScheduleEntry | null> => {
  if (!UUID.test(sessionId)) return null;
  return (await readSessions({ sessionId }))[0] ?? null;
});

export const getActiveSemester = cache(async () => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("semesters").select("*").eq("is_active", true).maybeSingle();
  if (error) throw new Error(`Could not read the semester: ${error.code}`);
  return data;
});
