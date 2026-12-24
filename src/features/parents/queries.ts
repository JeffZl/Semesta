import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import { rows } from "@/features/admin/queries";
import type { ClassSummary } from "@/features/learning/queries";
import type { ScheduleEntry } from "@/features/schedule/types";
import { isRecorded, type AttendanceStatus, type SessionState } from "@/lib/academic/session-strip";
import { createServerSupabase } from "@/lib/supabase/server";

import { CHILD_COOKIE } from "./child-cookie";
import type { RELATIONSHIPS } from "./errors";

export type Relationship = (typeof RELATIONSHIPS)[number];

export const getChildren = cache(async () => {
  const supabase = await createServerSupabase();
  return rows(await supabase.rpc("my_children")).map((row) => ({
    id: row.student_id,
    name: row.full_name,
    nim: row.nim,
    program: row.program,
    status: row.status,
    relationship: row.relationship as Relationship,
  }));
});
export type Child = Awaited<ReturnType<typeof getChildren>>[number];

/** The child chosen last, or the first one. */
export async function getChosenChild(): Promise<Child | null> {
  const children = await getChildren();
  const wanted = (await cookies()).get(CHILD_COOKIE)?.value;
  return children.find(({ id }) => id === wanted) ?? children[0] ?? null;
}

/** For students: who follows them. */
export async function getMyParents() {
  const supabase = await createServerSupabase();
  return rows(await supabase.rpc("my_parents")).map((row) => ({
    name: row.full_name,
    relationship: row.relationship as Relationship,
  }));
}

async function readSessions(studentId: string, period?: { from: Date; to: Date }) {
  const supabase = await createServerSupabase();
  return rows(
    await supabase.rpc("child_sessions", {
      p_student_id: studentId,
      ...(period && { p_from: period.from.toISOString(), p_to: period.to.toISOString() }),
    }),
  );
}

/** The child's timetable. Meeting links stay hidden: the database never sends them to parents. */
export async function getChildSchedule(studentId: string, from: Date, to: Date): Promise<ScheduleEntry[]> {
  return (await readSessions(studentId, { from, to })).map((row) => ({
    id: row.id,
    classId: row.class_id,
    course: row.course,
    courseCode: row.course_code,
    section: row.section,
    lecturerName: row.lecturer_name,
    number: row.number,
    type: row.type,
    topic: row.topic,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    mode: row.mode,
    room: row.room,
    meetingUrl: null,
    isCancelled: row.status === "cancelled",
    originalStartsAt: row.original_starts_at,
    changeReason: row.change_reason,
    attendance: row.is_closed ? "closed" : row.is_open ? "open" : "none",
    // The generated types do not know that this can be empty.
    ownStatus: row.own_status as AttendanceStatus | null,
  }));
}

type ChildClass = Pick<ClassSummary, "id" | "code" | "name" | "section" | "lecturerName" | "sessions"> & {
  states: Map<string, SessionState>;
  /** Recorded sessions, for how many absences are left. */
  recorded: { type: ScheduleEntry["type"]; status: AttendanceStatus }[];
};

/** Every class of this semester with the child's attendance. */
export const getChildClasses = cache(async (studentId: string): Promise<ChildClass[]> => {
  const classes = new Map<string, ChildClass>();
  for (const row of await readSessions(studentId)) {
    const found: ChildClass = classes.get(row.class_id) ?? {
      id: row.class_id,
      code: row.course_code,
      name: row.course,
      section: row.section,
      lecturerName: row.lecturer_name,
      sessions: [],
      states: new Map(),
      recorded: [],
    };
    const status = row.own_status as AttendanceStatus | null;
    found.sessions.push(row);
    if (status && isRecorded(status)) {
      found.states.set(row.id, status);
      found.recorded.push({ type: row.type, status });
    }
    classes.set(row.class_id, found);
  }
  return [...classes.values()]
    .map((item) => ({ ...item, sessions: item.sessions.toSorted((a, b) => a.number - b.number) }))
    .toSorted((a, b) => a.code.localeCompare(b.code));
});

/** For admins: every link, and everyone who can be linked. */
export async function getParentLinks() {
  const supabase = await createServerSupabase();
  const [links, parents, students] = await Promise.all([
    supabase.from("parent_links").select("id, parent_profile_id, student_id, relationship"),
    supabase.from("profiles").select("id, full_name").eq("role", "parent").order("full_name"),
    supabase.from("students").select("id, nim, profiles!inner(full_name)").order("nim"),
  ]);
  const people = rows(parents).map((row) => ({ id: row.id, name: row.full_name }));
  const children = rows(students).map((row) => ({ id: row.id, nim: row.nim, name: row.profiles.full_name }));
  return {
    parents: people,
    students: children,
    links: rows(links)
      .flatMap((row) => {
        const parent = people.find(({ id }) => id === row.parent_profile_id);
        const student = children.find(({ id }) => id === row.student_id);
        return parent && student
          ? [{ id: row.id, parent, student, relationship: row.relationship as Relationship }]
          : [];
      })
      .toSorted((a, b) => a.parent.name.localeCompare(b.parent.name) || a.student.nim.localeCompare(b.student.nim)),
  };
}
