import "server-only";

import { cache } from "react";
import { z } from "zod";

import { getRecord } from "@/features/records/queries";
import { lecturersOf, type LecturerOption } from "@/features/thesis/queries";
import {
  INTERNSHIP_KINDS,
  INTERNSHIP_MIN_SKS,
  isInternship,
  type InternshipFacts,
  type InternshipKind,
} from "@/lib/academic/internship";
import type { Term } from "@/lib/academic/semester";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

type Answer<T> = { data: T | null; error: { code: string } | null };
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read internships: ${error?.code ?? "empty"}`);
  return data;
}

export type Internship = {
  id: string;
  studentName: string;
  nim: string;
  program: Json;
  enrollmentId: string;
  courseId: string;
  course: Json;
  kind: InternshipKind;
  semester: { term: Term; year: string };
  place: string;
  location: string;
  plan: string;
  mentor: string;
  startsOn: string;
  endsOn: string;
  /** Why the place or the report came back. */
  note: string | null;
  supervisor: string | null;
  hasReport: boolean;
  scores: { field: number; supervisor: number } | null;
  duty: { isCoordinator: boolean; isSupervisor: boolean };
  facts: InternshipFacts;
};

/** Every internship this person may read, the newest semester first. The database decides which. */
export const getInternships = cache(async (internshipId?: string): Promise<Internship[]> => {
  const supabase = await createServerSupabase();
  const rows = read(await supabase.rpc("internship_overview", internshipId ? { p_internship_id: internshipId } : {}));
  return rows.flatMap((row) => {
    if (!isInternship(row.kind)) return [];
    // The generated types do not know which of these may be empty.
    const [field, supervisor] = [row.field_score as number | null, row.supervisor_score as number | null];
    return [
      {
        id: row.id,
        studentName: row.student_name,
        nim: row.nim,
        program: row.program,
        enrollmentId: row.enrollment_id,
        courseId: row.course_id,
        course: row.course,
        kind: row.kind,
        semester: { term: row.term, year: row.academic_year },
        place: row.place,
        location: row.location,
        plan: row.plan,
        mentor: row.mentor_name,
        startsOn: row.starts_on,
        endsOn: row.ends_on,
        note: row.note as string | null,
        supervisor: row.supervisor_name as string | null,
        hasReport: row.has_report,
        scores: field === null || supervisor === null ? null : { field: Number(field), supervisor: Number(supervisor) },
        duty: { isCoordinator: row.is_coordinator, isSupervisor: row.is_supervisor },
        facts: {
          status: row.status,
          confirmedEntries: row.confirmed_entries,
          pendingEntries: row.pending_entries,
        },
      },
    ];
  });
});

export async function getInternship(internshipId: string): Promise<Internship | null> {
  return z.uuid().safeParse(internshipId).success ? ((await getInternships(internshipId))[0] ?? null) : null;
}

export type LogbookEntry = {
  id: string;
  workedOn: string;
  activity: string;
  status: Tables<"internship_logs">["status"];
  feedback: string | null;
};

/** The days of one internship, the latest first. */
export async function getLogbook(internshipId: string): Promise<LogbookEntry[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase
      .from("internship_logs")
      .select("id, worked_on, activity, status, feedback")
      .eq("internship_id", internshipId)
      .order("worked_on", { ascending: false }),
  ).map((row) => ({
    id: row.id,
    workedOn: row.worked_on,
    activity: row.activity,
    status: row.status,
    feedback: row.feedback,
  }));
}

/** Lecturers of the faculty that this course belongs to. */
export async function getCourseLecturers(courseId: string): Promise<LecturerOption[]> {
  const supabase = await createServerSupabase();
  const course = await supabase.from("courses").select("study_programs(faculty_id)").eq("id", courseId).single();
  return lecturersOf(read(course).study_programs.faculty_id);
}

/** Taken in the KRS, but without a place yet. Row Level Security gives students only their own. */
export const getOpenEnrollments = cache(async (studentId: string) => {
  const supabase = await createServerSupabase();
  const [enrolled, internships] = await Promise.all([
    supabase
      .from("enrollments")
      .select("id, grades(points), classes!inner(course_id, courses!inner(kind))")
      .eq("student_id", studentId)
      .in("classes.courses.kind", INTERNSHIP_KINDS),
    getInternships(),
  ]);
  const started = new Set(internships.map(({ enrollmentId }) => enrollmentId));
  return read(enrolled)
    .filter((row) => !row.grades?.points && !started.has(row.id))
    .map((row) => ({ id: row.id, courseId: row.classes.course_id, kind: row.classes.courses.kind }));
});

/** The courses of the student's program, each with what the student has done or still needs. */
export async function getOwnInternships(studentId: string) {
  const supabase = await createServerSupabase();
  const [record, student, internships, open] = await Promise.all([
    getRecord(studentId),
    supabase.from("students").select("study_program_id").eq("id", studentId).single(),
    getInternships(),
    getOpenEnrollments(studentId),
  ]);
  const courses = read(
    await supabase
      .from("courses")
      .select("id, name, kind, recommended_semester")
      .eq("study_program_id", read(student).study_program_id)
      .in("kind", INTERNSHIP_KINDS)
      .order("recommended_semester"),
  );
  return courses.flatMap((course) => {
    if (!isInternship(course.kind)) return [];
    const own = internships.filter(({ courseId }) => courseId === course.id);
    return [
      {
        kind: course.kind,
        name: course.name,
        /** One that is not finished comes first, then the latest. */
        internship: own.find(({ facts }) => facts.status !== "finished") ?? own[0] ?? null,
        /** The place still has to be proposed, also after failing and taking the course again. */
        enrollmentId: open.find(({ courseId }) => courseId === course.id)?.id ?? null,
        passedSks: record?.passed ?? 0,
        neededSks: INTERNSHIP_MIN_SKS[course.kind],
      },
    ];
  });
}
export type OwnInternship = Awaited<ReturnType<typeof getOwnInternships>>[number];
