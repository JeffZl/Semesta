import "server-only";

import { cache } from "react";
import { z } from "zod";

import { getRecord } from "@/features/records/queries";
import { getActiveSemester, lecturerNames } from "@/features/schedule/queries";
import { bestAttempts, isPassed } from "@/lib/academic/grades";
import { THESIS_MIN_GPA, THESIS_MIN_SKS } from "@/lib/academic/krs";
import type { ThesisDuty, ThesisFacts } from "@/lib/academic/thesis";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

type Answer<T> = { data: T | null; error: { code: string; message: string } | null };
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read theses: ${error?.code ?? "empty"}`);
  return data;
}

const person = z.object({ id: z.string(), name: z.string() });
const supervisors = z.array(person.extend({ approvedAt: z.string().nullable() }));
const latestDefense = z
  .object({
    id: z.string(),
    attempt: z.number(),
    startsAt: z.string(),
    endsAt: z.string(),
    room: z.string().nullable(),
    meetingUrl: z.string().nullable(),
    result: z.enum(["failed", "passed", "revisions"]).nullable(),
    revisionNotes: z.string().nullable(),
    examiners: z.array(person),
    needsMyScore: z.boolean(),
    missingScores: z.number(),
  })
  .nullable();

export type Thesis = {
  id: string;
  studentId: string;
  studentName: string;
  nim: string;
  program: Json;
  title: string;
  abstract: string;
  note: string | null;
  preferredSupervisor: string;
  seminarPassedAt: string | null;
  /** Whether the thesis is in the student's KRS for the active semester. */
  isRegistered: boolean;
  semesters: number;
  supervisors: z.infer<typeof supervisors>;
  defense: z.infer<typeof latestDefense>;
  /** The lecturer who is looking, if it is one. */
  myLecturerId: string | null;
  duty: ThesisDuty;
  isExaminer: boolean;
  facts: ThesisFacts;
};

/** Every thesis this person may read, the newest first. The database decides which. */
export const getTheses = cache(async (thesisId?: string): Promise<Thesis[]> => {
  const supabase = await createServerSupabase();
  const rows = read(await supabase.rpc("thesis_overview", thesisId ? { p_thesis_id: thesisId } : {}));
  return rows.map((row): Thesis => {
    const people = supervisors.parse(row.supervisors);
    const defense = latestDefense.parse(row.defense);
    const mine = people.find(({ id }) => id === row.my_lecturer_id);
    return {
      id: row.id,
      studentId: row.student_id,
      studentName: row.student_name,
      nim: row.nim,
      program: row.program,
      title: row.title,
      abstract: row.abstract,
      // The generated types do not know which of these may be empty.
      note: row.note as string | null,
      preferredSupervisor: row.preferred_supervisor,
      seminarPassedAt: row.seminar_passed_at as string | null,
      isRegistered: row.is_registered,
      semesters: row.semesters,
      supervisors: people,
      defense,
      myLecturerId: row.my_lecturer_id as string | null,
      duty: {
        isCoordinator: row.is_coordinator,
        isSupervisor: row.is_supervisor,
        hasApproved: Boolean(mine?.approvedAt),
        waitingMeetings: row.waiting_for_me,
        needsMyScore: defense?.needsMyScore ?? false,
      },
      isExaminer: row.is_examiner,
      facts: {
        status: row.status,
        isSeminarPassed: row.seminar_passed_at !== null,
        confirmedMeetings: row.confirmed_meetings,
        supervisors: people.length,
        approvals: people.filter(({ approvedAt }) => approvedAt !== null).length,
        defense,
        hasFinalFile: row.has_final_file,
      },
    };
  });
});

export async function getThesis(thesisId: string): Promise<Thesis | null> {
  return z.uuid().safeParse(thesisId).success ? ((await getTheses(thesisId))[0] ?? null) : null;
}

export type Meeting = {
  id: string;
  supervisorId: string;
  metOn: string;
  notes: string;
  hasFile: boolean;
  status: Tables<"thesis_guidance_logs">["status"];
  feedback: string | null;
};

/** The meetings of one thesis, the latest first. */
export async function getMeetings(thesisId: string): Promise<Meeting[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase
      .from("thesis_guidance_logs")
      .select("id, supervisor_id, met_on, notes, file_path, status, feedback")
      .eq("thesis_id", thesisId)
      .order("met_on", { ascending: false })
      .order("created_at", { ascending: false }),
  ).map((row) => ({
    id: row.id,
    supervisorId: row.supervisor_id,
    metOn: row.met_on,
    notes: row.notes,
    hasFile: row.file_path !== null,
    status: row.status,
    feedback: row.feedback,
  }));
}

/** Every sidang of one thesis, the latest first. Students get the scores only after publishing. */
export async function getDefenses(thesisId: string) {
  const supabase = await createServerSupabase();
  const rows = read(
    await supabase
      .from("thesis_defenses")
      .select("id, attempt, starts_at, ends_at, room, result, thesis_scores(lecturer_id, role, score)")
      .eq("thesis_id", thesisId)
      .order("attempt", { ascending: false }),
  );
  const names = await lecturerNames([
    ...new Set(rows.flatMap((row) => row.thesis_scores.map(({ lecturer_id }) => lecturer_id))),
  ]);
  return rows.map((row) => ({
    id: row.id,
    attempt: row.attempt,
    startsAt: row.starts_at,
    result: row.result,
    scores: row.thesis_scores
      .map((score) => ({
        lecturerId: score.lecturer_id,
        name: names.get(score.lecturer_id) ?? "",
        role: score.role,
        score: score.score === null ? null : Number(score.score),
      }))
      .toSorted((a, b) => b.role.localeCompare(a.role) || a.name.localeCompare(b.name)),
  }));
}
export type Defense = Awaited<ReturnType<typeof getDefenses>>[number];

export type LecturerOption = { id: string; name: string };

export async function lecturersOf(facultyId: string): Promise<LecturerOption[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase.from("lecturer_directory").select("id, full_name").eq("faculty_id", facultyId).order("full_name"),
  ).flatMap((row) => (row.id && row.full_name ? [{ id: row.id, name: row.full_name }] : []));
}

/** Lecturers of the faculty that this thesis belongs to. */
export async function getThesisLecturers(thesisId: string): Promise<LecturerOption[]> {
  const supabase = await createServerSupabase();
  const thesis = await supabase.from("theses").select("preferred_supervisor_id").eq("id", thesisId).single();
  const preferred = await supabase
    .from("lecturer_directory")
    .select("faculty_id")
    .eq("id", read(thesis).preferred_supervisor_id)
    .single();
  const { faculty_id } = read(preferred);
  return faculty_id ? lecturersOf(faculty_id) : [];
}

/** What a student without a thesis needs: the three requirements, and whether they took it in their KRS. */
export async function getThesisStart(studentId: string) {
  const supabase = await createServerSupabase();
  const [record, student, semester] = await Promise.all([
    getRecord(studentId),
    supabase.from("students").select("study_program_id, study_programs(faculty_id)").eq("id", studentId).single(),
    getActiveSemester(),
  ]);
  const { study_program_id, study_programs } = read(student);
  const course = read(
    await supabase
      .from("courses")
      .select("id, course_prerequisites!course_prerequisites_course_id_fkey(required_course_id)")
      .eq("study_program_id", study_program_id)
      .eq("kind", "thesis")
      .limit(1),
  )[0];
  const requiredIds = course?.course_prerequisites.map((row) => row.required_course_id) ?? [];
  const [required, enrolled, lecturers] = await Promise.all([
    supabase.from("courses").select("id, name").in("id", requiredIds),
    supabase
      .from("enrollments")
      .select("id, classes!inner(semester_id, courses!inner(kind))")
      .eq("student_id", studentId)
      .eq("classes.semester_id", semester?.id ?? "00000000-0000-0000-0000-000000000000")
      .eq("classes.courses.kind", "thesis"),
    lecturersOf(study_programs.faculty_id),
  ]);
  const best = bestAttempts(record?.results ?? []);
  return {
    hasCourse: course !== undefined,
    passedSks: record?.passed ?? 0,
    gpa: record?.ipk ?? null,
    hasSks: (record?.passed ?? 0) >= THESIS_MIN_SKS,
    hasGpa: (record?.ipk ?? 0) >= THESIS_MIN_GPA,
    courses: read(required).map((row) => ({
      id: row.id,
      name: row.name,
      isPassed: isPassed(best.get(row.id)?.points ?? 0),
    })),
    isEnrolled: read(enrolled).length > 0,
    lecturers,
  };
}
export type ThesisStart = Awaited<ReturnType<typeof getThesisStart>>;
