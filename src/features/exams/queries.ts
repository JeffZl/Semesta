import "server-only";

import { getMyClasses } from "@/features/learning/queries";
import { getSessionStates } from "@/features/attendance/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import { attendanceStanding } from "@/lib/academic/attendance";
import { isRecorded } from "@/lib/academic/session-strip";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

type Answer<T> = { data: T | null; error: { code: string } | null };

/** Row Level Security already limits every read. A failed read shows the error page. */
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read exams: ${error?.code ?? "empty"}`);
  return data;
}

export const EXAM_TYPES = ["uts", "uas"] as const;
export type ExamType = (typeof EXAM_TYPES)[number];

type Exam = {
  id: string;
  type: ExamType;
  course: Json;
  section: string;
  startsAt: string;
  endsAt: string;
  isCancelled: boolean;
  room: string | null;
};
export type OwnExam = Exam & { seat: number | null; absences: number; canSit: boolean };
export type ExamRow = Exam & { classId: string; given: number; total: number };

/** The student's own UTS and UAS in the active semester, in order of time. */
export async function getOwnExams(profileId: string): Promise<OwnExam[]> {
  const classes = (await getMyClasses("student", profileId)).filter(({ kind }) => kind === "regular");
  if (classes.length === 0) return [];
  const ids = classes.map(({ id }) => id);
  const supabase = await createServerSupabase();
  const [states, answer] = await Promise.all([
    getSessionStates("student", ids.join(",")),
    supabase
      .from("class_sessions")
      .select("id, class_id, type, starts_at, ends_at, status, room, exam_seats(seat_number)")
      .in("class_id", ids)
      .in("type", EXAM_TYPES)
      .order("starts_at"),
  ]);
  return read(answer).map((row) => {
    const found = classes.find(({ id }) => id === row.class_id)!;
    const type: ExamType = row.type === "uts" ? "uts" : "uas";
    const { absences, canSitUas } = attendanceStanding(
      found.sessions.flatMap((session) => {
        const state = states.get(session.id);
        return state && isRecorded(state) ? [{ type: session.type, status: state }] : [];
      }),
    );
    return {
      id: row.id,
      type,
      course: found.name,
      section: found.section,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      isCancelled: row.status === "cancelled",
      room: row.room,
      seat: row.exam_seats[0]?.seat_number ?? null,
      absences,
      canSit: type === "uts" || canSitUas,
    };
  });
}

/** Every exam of one kind in the active semester, for admins. */
export async function getExams(type: ExamType): Promise<{ semesterId: string; exams: ExamRow[] } | null> {
  const semester = await getActiveSemester();
  if (!semester) return null;
  const supabase = await createServerSupabase();
  const rows = read(
    await supabase
      .from("class_sessions")
      .select(
        `id, class_id, starts_at, ends_at, status, room, exam_seats(count),
         classes!inner(semester_id, section, courses(name), enrollments(count))`,
      )
      .eq("classes.semester_id", semester.id)
      .eq("type", type)
      .order("starts_at"),
  );
  return {
    semesterId: semester.id,
    exams: rows.map((row) => ({
      id: row.id,
      classId: row.class_id,
      type,
      course: row.classes.courses.name,
      section: row.classes.section,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      isCancelled: row.status === "cancelled",
      room: row.room,
      given: row.exam_seats[0]?.count ?? 0,
      total: row.classes.enrollments[0]?.count ?? 0,
    })),
  };
}

/** Seat numbers by student, for the attendance list of an exam. */
export async function getSeats(sessionId: string): Promise<Record<string, number>> {
  const supabase = await createServerSupabase();
  return Object.fromEntries(
    read(await supabase.from("exam_seats").select("student_id, seat_number").eq("session_id", sessionId)).map((row) => [
      row.student_id,
      row.seat_number,
    ]),
  );
}
