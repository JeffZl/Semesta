import "server-only";

import { cache } from "react";
import { z } from "zod";

import { positionState, type ApplicationStatus, type PositionState } from "@/lib/academic/assistants";
import type { Role } from "@/lib/auth/roles";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/service";

import { toAssistantError, type AssistantError } from "./errors";

type Answer<T> = { data: T | null; error: { code: string } | null };
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read the assistants: ${error?.code ?? "empty"}`);
  return data;
}

/** A class with its course and section, or a unit of the campus. */
export type Post = { classId: string; course: Json; section: string } | { classId: null; unit: string };
type PostRow = { class_id: string | null; course: Json; section: string | null; unit: string | null };
const toPost = (row: PostRow): Post =>
  row.class_id
    ? { classId: row.class_id, course: row.course, section: row.section ?? "" }
    : { classId: null, unit: row.unit ?? "" };

const meetings = z.array(
  z.object({ weekday: z.number(), start_time: z.string(), end_time: z.string(), room: z.string().nullable() }),
);

export type Opening = {
  id: string;
  post: Post;
  lecturer: string | null;
  location: string | null;
  shifts: string | null;
  description: string;
  places: number;
  taken: number;
  /** Only for those who decide. */
  applicants: number | null;
  closesAt: string;
  meetings: { weekday: number; startTime: string; endTime: string }[];
  /** Only for students: the rule they do not meet. */
  problem: AssistantError | null;
};

/** Every vacancy of this semester for students and admins, and those of the own classes for a lecturer. */
export const getOpenings = cache(async (): Promise<Opening[]> => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("assistant_openings")).map((row) => ({
    id: row.vacancy_id,
    post: toPost(row),
    // The generated types do not know which of these can be empty.
    lecturer: row.lecturer_name as string | null,
    location: row.location as string | null,
    shifts: row.shifts as string | null,
    description: row.description,
    places: row.places,
    taken: row.taken,
    applicants: row.applicants as number | null,
    closesAt: row.closes_at,
    meetings: meetings.parse(row.meetings).map(({ weekday, start_time, end_time }) => ({
      weekday,
      startTime: start_time.slice(0, 5),
      endTime: end_time.slice(0, 5),
    })),
    problem: row.problem ? toAssistantError(row.problem) : null,
  }));
});

export type Position = {
  id: string;
  vacancyId: string;
  post: Post;
  student: string;
  nim: string;
  program: Json;
  reason: string;
  status: ApplicationStatus;
  state: PositionState;
  note: string | null;
  sentAt: string;
  decidedAt: string | null;
  /** Both only for those who decide, while the application waits. */
  gpa: number | null;
  letter: string | null;
  year: string;
  term: "ganjil" | "genap" | "antara";
  endsOn: string;
  confirmedHours: number;
  pendingEntries: number;
  /** The lecturer of the class, or an admin for a unit: they confirm the hours. */
  canManage: boolean;
};

/** Applications and positions of every semester: the own ones, those for the own classes, or all for an admin. */
export const getPositions = cache(async (): Promise<Position[]> => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("assistant_list")).map((row) => {
    const status = row.status as ApplicationStatus;
    return {
      id: row.application_id,
      vacancyId: row.vacancy_id,
      post: toPost(row),
      student: row.student_name,
      nim: row.nim,
      program: row.program,
      reason: row.reason,
      status,
      state: positionState({ status, isCurrent: row.is_current, isFinished: row.is_finished }),
      note: row.note as string | null,
      sentAt: row.sent_at,
      decidedAt: row.decided_at as string | null,
      gpa: row.gpa as number | null,
      letter: row.letter as string | null,
      year: row.academic_year,
      term: row.term,
      endsOn: row.ends_on,
      confirmedHours: Number(row.confirmed_hours),
      pendingEntries: row.pending_entries,
      canManage: row.can_manage,
    };
  });
});

/** Whether this person decides about an application now. The lecturer comes first for a class, then the admin. */
export const canDecide = (role: Role, { post, state, canManage }: Position): boolean =>
  role === "lecturer"
    ? canManage && state === "submitted"
    : role === "admin" && state === (post.classId === null ? "submitted" : "chosen");

export type HoursEntry = {
  id: string;
  applicationId: string;
  workedOn: string;
  hours: number;
  activity: string;
  status: "pending" | "confirmed" | "returned";
  feedback: string | null;
};

/** Every day that was written down, the newest first. For the same people as the positions. */
export const getHours = cache(async (): Promise<HoursEntry[]> => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("assistant_log")).map((row) => ({
    id: row.entry_id,
    applicationId: row.application_id,
    workedOn: row.worked_on,
    hours: Number(row.hours),
    activity: row.activity,
    status: row.status,
    feedback: row.feedback as string | null,
  }));
});

export type FinishedPosition = { id: string; post: Post; hours: number; endedOn: string };

/** Finished positions, for the activity points. For the student, the dosen wali, and admins. */
export const getFinishedPositions = cache(async (studentId: string): Promise<FinishedPosition[]> => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("assistant_certificates", { p_student_id: studentId })).map((row) => ({
    id: row.application_id,
    // Here only the names matter, so the class itself is not asked for.
    post: toPost({ ...row, class_id: row.course ? row.application_id : null }),
    hours: Number(row.hours),
    endedOn: row.ended_on,
  }));
});

export type AssistantCertificate = {
  name: string;
  program: Json;
  degree: string;
  post: Post;
  hours: number;
  year: string;
  term: Position["term"];
  endedOn: string;
};

/** For the public page, which has no login. The code itself is the permission. */
export async function verifyAssistant(code: string): Promise<AssistantCertificate | null> {
  const row = read(await createServiceSupabase().rpc("verify_assistant", { p_code: code }))[0];
  return row
    ? {
        name: row.full_name,
        program: row.program,
        degree: row.degree,
        post: toPost({ ...row, class_id: row.course ? code : null }),
        hours: Number(row.hours),
        year: row.academic_year,
        term: row.term,
        endedOn: row.ended_on,
      }
    : null;
}

/** The certificate of a finished position of this student. Only the student and those who may read it get one. */
export async function getAssistantCertificate(
  studentId: string,
  applicationId: string,
): Promise<(AssistantCertificate & { code: string }) | null> {
  if (![studentId, applicationId].every((id) => z.uuid().safeParse(id).success)) return null;
  const supabase = await createServerSupabase();
  const rows = read(await supabase.rpc("assistant_certificates", { p_student_id: studentId }));
  const code = rows.find((row) => row.application_id === applicationId)?.code;
  const found = code ? await verifyAssistant(code) : null;
  return found && code ? { ...found, code } : null;
}
