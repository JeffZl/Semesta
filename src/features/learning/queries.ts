import "server-only";

import { cache } from "react";
import { z } from "zod";

import { getActiveSemester, getAssistedClasses, lecturerNames } from "@/features/schedule/queries";
import { jakartaDate } from "@/lib/academic/dates";
import type { CourseKind } from "@/lib/academic/krs";
import type { AssignmentTiming } from "@/lib/academic/assignments";
import type { GroupMode, GroupRules } from "@/lib/academic/groups";
import type { Criterion } from "@/lib/academic/rubric";
import type { SessionCell, SessionState } from "@/lib/academic/session-strip";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

import type { ClassRole } from "./class-frame";

type Answer<T> = { data: T | null; error: { code: string } | null };

/** Row Level Security already limits every read. A failed read shows the error page. */
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read class data: ${error?.code ?? "empty"}`);
  return data;
}

type SessionRow = Pick<
  Tables<"class_sessions">,
  "id" | "number" | "type" | "topic" | "starts_at" | "ends_at" | "status"
>;
export type ClassSummary = {
  id: string;
  code: string;
  name: Json;
  section: string;
  kind: CourseKind;
  lecturerId: string;
  lecturerName: string;
  sessions: SessionRow[];
};

const CLASS_COLUMNS = `
  id, section, lecturer_id, courses!inner(code, name, kind),
  class_sessions(id, number, type, topic, starts_at, ends_at, status)
` as const;
type ClassRow = Pick<Tables<"classes">, "id" | "section" | "lecturer_id"> & {
  courses: Pick<Tables<"courses">, "code" | "name" | "kind">;
  class_sessions: SessionRow[];
};
const toSummary = (row: ClassRow, names: Map<string, string>): ClassSummary => ({
  id: row.id,
  code: row.courses.code,
  name: row.courses.name,
  section: row.section,
  kind: row.courses.kind,
  lecturerId: row.lecturer_id,
  lecturerName: names.get(row.lecturer_id) ?? "",
  sessions: row.class_sessions.toSorted((a, b) => a.number - b.number),
});

/** Past sessions without a status are shown as not recorded. */
export const toCells = (
  sessions: readonly SessionRow[],
  states: ReadonlyMap<string, SessionState>,
  now: Date,
): SessionCell[] =>
  sessions.map((row) => ({
    number: row.number,
    type: row.type,
    isToday: row.status === "scheduled" && jakartaDate(new Date(row.starts_at)) === jakartaDate(now),
    state:
      row.status === "cancelled"
        ? "cancelled"
        : (states.get(row.id) ?? (new Date(row.starts_at) < now ? "unrecorded" : "upcoming")),
  }));

/** The classes a student takes, or a lecturer teaches, in the active semester. */
export const getMyClasses = cache(async (role: "student" | "lecturer", profileId: string): Promise<ClassSummary[]> => {
  const semester = await getActiveSemester();
  if (!semester) return [];
  const supabase = await createServerSupabase();
  const rows: ClassRow[] =
    role === "student"
      ? read(
          await supabase
            .from("enrollments")
            .select(`students!inner(profile_id), classes!inner(semester_id, ${CLASS_COLUMNS})`)
            .eq("students.profile_id", profileId)
            .eq("classes.semester_id", semester.id),
        ).map((row) => row.classes)
      : read(
          await supabase
            .from("classes")
            .select(`lecturers!inner(profile_id), ${CLASS_COLUMNS}`)
            .eq("lecturers.profile_id", profileId)
            .eq("semester_id", semester.id),
        );
  const names = await lecturerNames([...new Set(rows.map((row) => row.lecturer_id))]);
  return rows
    .map((row) => toSummary(row, names))
    .sort((a, b) => a.code.localeCompare(b.code) || a.section.localeCompare(b.section));
});

/** One class, only for the people in it. Everyone signed in may read the list of classes, so this checks again. */
export const getClass = cache(
  async (classId: string, role: ClassRole, profileId: string): Promise<ClassSummary | null> => {
    if (!z.uuid().safeParse(classId).success) return null;
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("classes")
      .select(`${CLASS_COLUMNS}, lecturers!inner(profile_id)`)
      .eq("id", classId)
      .maybeSingle();
    if (error) throw new Error(`Could not read the class: ${error.code}`);
    if (!data) return null;

    if (role === "lecturer" && data.lecturers.profile_id !== profileId) return null;
    if (role === "student") {
      const own = read(
        await supabase
          .from("enrollments")
          .select("id, students!inner(profile_id)")
          .eq("class_id", classId)
          .eq("students.profile_id", profileId),
      );
      if (own.length === 0) return null;
    } else if (role === "assistant" && !(await getAssistedClasses()).includes(classId)) return null;
    return toSummary(data, await lecturerNames([data.lecturer_id]));
  },
);

export type Material = {
  id: string;
  sessionId: string;
  title: string;
  url: string | null;
  isPublished: boolean;
  isByAssistant: boolean;
};

export async function getMaterials(classId: string): Promise<Material[]> {
  const supabase = await createServerSupabase();
  const rows = read(
    await supabase
      .from("materials")
      .select("id, session_id, title, url, is_published, prepared_by, class_sessions!inner(class_id)")
      .eq("class_sessions.class_id", classId)
      .order("created_at"),
  );
  return rows.map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    title: row.title,
    url: row.url,
    isPublished: row.is_published,
    isByAssistant: row.prepared_by !== null,
  }));
}

export type Submission = {
  id: string;
  studentId: string;
  submittedAt: string;
  score: number | null;
  /** Prepared by an assistant, and not changed by the lecturer since. */
  isDraft: boolean;
  /** By criterion, when the assignment has a rubric and there is a score. */
  points: Record<string, number> | null;
  feedback: string;
};
export type Assignment = {
  id: string;
  classId: string;
  sessionId: string | null;
  title: string;
  instructions: string;
  dueAt: string;
  allowLate: boolean;
  hasAttachment: boolean;
  scoresPublishedAt: string | null;
  /** Null for individual work. */
  groupRules: GroupRules | null;
  /** Empty without a rubric. */
  rubric: Criterion[];
  /** The group of each student. For a student only their own, and for the lecturer everyone's. */
  placed: { studentId: string; groupId: string }[];
  /** For a student only their own, and for the lecturer everyone's. */
  submissions: Submission[];
};

const ASSIGNMENT_COLUMNS = `
  id, class_id, session_id, title, instructions, due_at, allow_late, attachment_path, scores_published_at,
  group_mode, group_min, group_max, groups_close_at, project_group_members(student_id, group_id),
  rubric_criteria(id, number, title, description, points),
  submissions(id, student_id, submitted_at, submission_reviews(score, feedback, drafted_by, rubric_scores(criterion_id, points)))
` as const;
// PostgREST also lists the database function add_group as a column of this table. Nobody may call it.
type AssignmentRow = Omit<Tables<"assignments">, "created_at" | "is_demo" | "add_group"> & {
  project_group_members: Pick<Tables<"project_group_members">, "student_id" | "group_id">[];
  rubric_criteria: Pick<Tables<"rubric_criteria">, "id" | "number" | "title" | "description" | "points">[];
  submissions: (Pick<Tables<"submissions">, "id" | "student_id" | "submitted_at"> & {
    submission_reviews:
      | (Pick<Tables<"submission_reviews">, "score" | "feedback" | "drafted_by"> & {
          rubric_scores: Pick<Tables<"rubric_scores">, "criterion_id" | "points">[];
        })
      | null;
  })[];
};
const toPoints = (rows: readonly Pick<Tables<"rubric_scores">, "criterion_id" | "points">[]) =>
  rows.length === 0 ? null : Object.fromEntries(rows.map((row) => [row.criterion_id, Number(row.points)]));
const toAssignment = (row: AssignmentRow): Assignment => ({
  id: row.id,
  classId: row.class_id,
  sessionId: row.session_id,
  title: row.title,
  instructions: row.instructions,
  dueAt: row.due_at,
  allowLate: row.allow_late,
  hasAttachment: row.attachment_path !== null,
  scoresPublishedAt: row.scores_published_at,
  groupRules:
    row.group_mode === null || row.group_min === null || row.group_max === null
      ? null
      : { mode: row.group_mode as GroupMode, min: row.group_min, max: row.group_max, closesAt: row.groups_close_at },
  rubric: row.rubric_criteria
    .toSorted((a, b) => a.number - b.number)
    .map(({ id, title, description, points }) => ({ id, title, description, points })),
  placed: row.project_group_members.map((item) => ({ studentId: item.student_id, groupId: item.group_id })),
  submissions: row.submissions.map((item) => ({
    id: item.id,
    studentId: item.student_id,
    submittedAt: item.submitted_at,
    score: item.submission_reviews ? Number(item.submission_reviews.score) : null,
    isDraft: Boolean(item.submission_reviews?.drafted_by),
    points: toPoints(item.submission_reviews?.rubric_scores ?? []),
    feedback: item.submission_reviews?.feedback ?? "",
  })),
});

/** Work that waits for a score. A group counts once. */
export function countWaiting({ groupRules, placed, submissions }: Assignment): number {
  const waiting = submissions.filter(({ score }) => score === null);
  if (!groupRules) return waiting.length;
  const groupOf = new Map(placed.map(({ studentId, groupId }) => [studentId, groupId]));
  return new Set(waiting.map(({ studentId }) => groupOf.get(studentId) ?? studentId)).size;
}

/** How an assignment stands for the student who reads it. */
export const timingOf = (assignment: Assignment): AssignmentTiming => {
  const own = assignment.submissions[0];
  return {
    dueAt: assignment.dueAt,
    allowLate: assignment.allowLate,
    submittedAt: own?.submittedAt ?? null,
    scoresPublishedAt: assignment.scoresPublishedAt,
    hasScore: own?.score !== null && own?.score !== undefined,
  };
};

export async function getAssignments(classIds: readonly string[]): Promise<Assignment[]> {
  if (classIds.length === 0) return [];
  const supabase = await createServerSupabase();
  return read(
    await supabase.from("assignments").select(ASSIGNMENT_COLUMNS).in("class_id", classIds).order("due_at"),
  ).map(toAssignment);
}

export async function getAssignment(assignmentId: string, classId: string): Promise<Assignment | null> {
  if (!z.uuid().safeParse(assignmentId).success) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("assignments")
    .select(ASSIGNMENT_COLUMNS)
    .eq("id", assignmentId)
    .eq("class_id", classId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the assignment: ${error.code}`);
  return data && toAssignment(data);
}

/** Classmates have no NIM. */
export type Person = { id: string; name: string; nim: string | null; program: Json };
export const getClassPeople = cache(async (classId: string): Promise<Person[]> => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("class_people", { p_class_id: classId })).map((row) => ({
    id: row.student_id,
    name: row.full_name,
    nim: row.nim as string | null,
    program: row.program,
  }));
});

export type Announcement = {
  id: string;
  scope: "class" | "program" | "all";
  title: string;
  body: string;
  createdAt: string;
  /** The course and section, or the study program. */
  target: { name: Json; section: string | null } | null;
};

/** The newest first. Without a class, everything this person may read. */
export async function getAnnouncements({
  classId,
  since,
  limit = 50,
}: { classId?: string; since?: Date; limit?: number } = {}): Promise<Announcement[]> {
  const supabase = await createServerSupabase();
  let query = supabase
    .from("announcements")
    .select("id, scope, title, body, created_at, classes(section, courses(name)), study_programs(name)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (classId) query = query.eq("class_id", classId);
  if (since) query = query.gte("created_at", since.toISOString());
  return read(await query).map((row) => ({
    id: row.id,
    scope: row.scope,
    title: row.title,
    body: row.body,
    createdAt: row.created_at,
    target: row.classes
      ? { name: row.classes.courses.name, section: row.classes.section }
      : row.study_programs && { name: row.study_programs.name, section: null },
  }));
}

export type Notification = { id: string; key: string; params: Json; createdAt: string; isRead: boolean };

export async function getNotifications(profileId: string): Promise<Notification[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase
      .from("notifications")
      .select("id, message_key, params, created_at, read_at")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false })
      .limit(100),
  ).map((row) => ({
    id: row.id,
    key: row.message_key,
    params: row.params,
    createdAt: row.created_at,
    isRead: row.read_at !== null,
  }));
}

/** For the bell. The page still works when counting fails. */
export async function countUnread(profileId: string): Promise<number> {
  const supabase = await createServerSupabase();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .is("read_at", null);
  if (error) console.error("Could not count notifications:", error.code);
  return count ?? 0;
}
