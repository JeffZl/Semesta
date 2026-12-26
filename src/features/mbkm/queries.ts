import "server-only";

import { cache } from "react";
import { z } from "zod";

import type { LecturerOption } from "@/features/thesis/queries";
import type { Attempt } from "@/lib/academic/grades";
import { MBKM_KINDS, MBKM_STATUSES, mbkmCourses, type MbkmKind, type MbkmStatus } from "@/lib/academic/mbkm";
import type { Term } from "@/lib/academic/semester";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

import { toMbkmError, type MbkmError } from "./errors";

type Answer<T> = { data: T | null; error: { code: string } | null };
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read MBKM: ${error?.code ?? "empty"}`);
  return data;
}

const courses = z.array(
  z.object({
    id: z.string(),
    code: z.string(),
    name: z.custom<Json>(),
    sks: z.number(),
    score: z.number().nullable(),
    letter: z.string().nullable(),
  }),
);

export type Mbkm = {
  id: string;
  studentName: string;
  nim: string;
  program: Json;
  semesterId: string;
  semester: { term: Term; year: string };
  kind: MbkmKind;
  place: string;
  location: string;
  plan: string;
  status: MbkmStatus;
  supervisor: string | null;
  advisorNote: string | null;
  note: string | null;
  courses: z.infer<typeof courses>;
  sks: number;
  hasStarted: boolean;
  isAdvisor: boolean;
  isSupervisor: boolean;
};

/** Every MBKM this person may read, or only those of one student. The database decides which. */
export const getMbkms = cache(async (studentId?: string): Promise<Mbkm[]> => {
  const supabase = await createServerSupabase();
  const rows = read(await supabase.rpc("mbkm_overview", studentId ? { p_student_id: studentId } : {}));
  return rows.map((row) => ({
    id: row.id,
    studentName: row.student_name,
    nim: row.nim,
    program: row.program,
    semesterId: row.semester_id,
    semester: { term: row.term, year: row.academic_year },
    kind: z.enum(MBKM_KINDS).parse(row.kind),
    place: row.place,
    location: row.location,
    plan: row.plan,
    status: z.enum(MBKM_STATUSES).parse(row.status),
    // The generated types do not know that these can be empty.
    supervisor: row.supervisor_name as string | null,
    advisorNote: row.advisor_note as string | null,
    note: row.note as string | null,
    courses: courses.parse(row.courses),
    sks: row.sks,
    hasStarted: row.has_started,
    isAdvisor: row.is_advisor,
    isSupervisor: row.is_supervisor,
  }));
});

/** What waits for this person: a decision, or the grades of a semester that has started. */
export const mbkmTask = (row: Mbkm, role: "lecturer" | "admin"): "review" | "grade" | null =>
  role === "admin"
    ? row.status === "admin"
      ? "review"
      : null
    : row.status === "advisor" && row.isAdvisor
      ? "review"
      : row.status === "active" && row.isSupervisor && row.hasStarted
        ? "grade"
        : null;

export type MbkmCourse = { id: string; code: string; name: Json; sks: number };

/** Why the student cannot apply now, or the courses that an MBKM can replace. */
export async function getMbkmOptions(
  studentId: string,
): Promise<{ block: MbkmError } | { block: null; courses: MbkmCourse[] }> {
  const supabase = await createServerSupabase();
  const { data: block, error } = await supabase.rpc("my_mbkm_block");
  if (error) throw new Error(`Could not read MBKM: ${error.code}`);
  if (block) return { block: toMbkmError(block) };

  const found = await supabase.from("students").select("study_program_id").eq("id", studentId).single();
  const programId = read(found).study_program_id;
  const [offered, rules, record] = await Promise.all([
    supabase.from("courses").select("id, code, name, sks, kind").eq("study_program_id", programId).order("code"),
    supabase.from("course_prerequisites").select("course_id, required_course_id"),
    supabase.rpc("student_record", { p_student_id: studentId }),
  ]);
  const required = read(rules);
  const attempts = read(record).map((row): Attempt => ({
    courseId: row.course_id,
    sks: row.sks,
    points: Number(row.points),
    semesterStartsOn: row.starts_on,
  }));
  const all = read(offered).map((row) => ({
    ...row,
    requires: required.flatMap((rule) => (rule.course_id === row.id ? [rule.required_course_id] : [])),
  }));
  return {
    block: null,
    courses: mbkmCourses(all, attempts).map(({ id, code, name, sks }) => ({ id, code, name, sks })),
  };
}

/** Every lecturer can look after an MBKM, also from another faculty. */
export async function getSupervisors(): Promise<LecturerOption[]> {
  const supabase = await createServerSupabase();
  return read(await supabase.from("lecturer_directory").select("id, full_name").order("full_name")).flatMap((row) =>
    row.id && row.full_name ? [{ id: row.id, name: row.full_name }] : [],
  );
}
