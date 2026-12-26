import "server-only";

import { getMbkms, type Mbkm } from "@/features/mbkm/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import { cumulativeGpa, type Attempt } from "@/lib/academic/grades";
import { isMbkmRunning } from "@/lib/academic/mbkm";
import { currentPlan, type PlanCourse, type PlanEntry, type PlanFacts } from "@/lib/academic/planner";
import { studentSemester } from "@/lib/academic/semester";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

import { letterSchema } from "./schemas";

type Answer<T> = { data: T | null; error: { code: string } | null };
/** Row Level Security already limits every read. A failed read shows the error page. */
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read the plan: ${error?.code ?? "empty"}`);
  return data;
}

export type NamedCourse = PlanCourse & { code: string; name: Json };
export type Plan = {
  facts: Omit<PlanFacts, "courses"> & { courses: NamedCourse[] };
  entries: PlanEntry[];
  entryYear: number;
  /** From published results only. */
  gpa: number | null;
};

/** Null without an active semester, or when this person may not see the student. */
export async function getPlan(studentId: string, now: Date): Promise<Plan | null> {
  const semester = await getActiveSemester();
  if (!semester) return null;
  const supabase = await createServerSupabase();
  const found = await supabase
    .from("students")
    .select("study_program_id, entry_year")
    .eq("id", studentId)
    .maybeSingle();
  if (found.error) throw new Error(`Could not read the student: ${found.error.code}`);
  if (!found.data) return null;
  const { study_program_id: programId, entry_year: entryYear } = found.data;

  const [courses, rules, record, krs, saved, mbkms] = await Promise.all([
    supabase
      .from("courses")
      .select("id, code, name, sks, is_required, kind, recommended_semester")
      .eq("study_program_id", programId)
      .order("code"),
    supabase.from("course_prerequisites").select("course_id, required_course_id"),
    supabase.rpc("student_record", { p_student_id: studentId }),
    supabase
      .from("krs")
      .select("krs_items(classes(course_id))")
      .eq("student_id", studentId)
      .eq("semester_id", semester.id)
      .eq("status", "approved")
      .maybeSingle(),
    supabase.from("course_plans").select("course_id, semester, expected_letter").eq("student_id", studentId),
    getMbkms(studentId),
  ]);
  // Row Level Security shows a lecturer the names of their students, but only the dosen wali may read on.
  if (record.error?.message === "not_allowed") return null;
  if (krs.error) throw new Error(`Could not read the KRS: ${krs.error.code}`);

  const required = read(rules);
  const attempts = read(record).map((row): Attempt => ({
    courseId: row.course_id,
    sks: row.sks,
    points: Number(row.points),
    semesterStartsOn: row.starts_on,
    isShort: row.term === "antara",
  }));
  const number = studentSemester(entryYear, Number(semester.academic_year.slice(0, 4)), semester.term);
  const isShort = semester.term === "antara";
  const isMbkm = (row: Mbkm) => row.semesterId === semester.id && isMbkmRunning(row.status);
  const replaced = mbkms.filter(isMbkm).flatMap((row) => row.courses.map(({ id }) => id));
  // This semester can be planned until its KRS or MBKM is approved, or the KRS is closed. A semester antara belongs to
  // the genap before it, which is over.
  const isSettled = isShort || krs.data !== null || replaced.length > 0 || now >= new Date(semester.krs_closes_at);
  // A result of this semester is a real grade already, so there is nothing left to expect.
  const graded = new Set(
    attempts.filter((row) => row.semesterStartsOn === semester.starts_on).map(({ courseId }) => courseId),
  );
  const facts = {
    courses: read(courses).map((row): NamedCourse => ({
      id: row.id,
      code: row.code,
      name: row.name,
      sks: row.sks,
      isRequired: row.is_required,
      kind: row.kind,
      recommendedSemester: row.recommended_semester,
      requires: required.flatMap((rule) => (rule.course_id === row.id ? [rule.required_course_id] : [])),
    })),
    attempts,
    current: {
      semester: number,
      courseIds: [...(krs.data?.krs_items ?? []).map((item) => item.classes.course_id), ...replaced].filter(
        (id) => !graded.has(id),
      ),
      isShort,
    },
    from: isSettled ? number + 1 : number,
  };
  const entries = read(saved).map((row): PlanEntry => ({
    courseId: row.course_id,
    semester: row.semester,
    expected: letterSchema.nullable().parse(row.expected_letter),
  }));
  return { facts, entries: currentPlan(entries, facts), entryYear, gpa: cumulativeGpa(attempts) };
}
