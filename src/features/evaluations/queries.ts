import "server-only";

import { cache } from "react";

import type { EvaluationQuestion } from "@/lib/academic/evaluation";
import type { Term } from "@/lib/academic/semester";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

type Answer<T> = { data: T | null; error: { code: string } | null };
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read evaluations: ${error?.code ?? "empty"}`);
  return data;
}

/** The classes that the signed-in student can still evaluate. Empty for everyone else. */
export const getOpenEvaluations = cache(async () => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("my_open_evaluations")).map((row) => ({
    classId: row.class_id,
    course: row.course,
    code: row.code,
    section: row.section,
    lecturer: row.lecturer_name,
    semesterId: row.semester_id,
    term: row.term,
    year: row.academic_year,
  }));
});
export type OpenEvaluation = Awaited<ReturnType<typeof getOpenEvaluations>>[number];

/** Whether a student must answer something before this KHS opens. Older semesters are never held back. */
export const isKhsWaiting = async (semesterId: string): Promise<boolean> =>
  (await getOpenEvaluations()).some((item) => item.semesterId === semesterId);

export type EvaluationResultRow = {
  classId: string;
  course: Json;
  code: string;
  section: string;
  lecturer: string;
  semesterId: string;
  term: Term;
  year: string;
  students: number;
  responses: number;
  isPublished: boolean;
  /** Null while the database keeps them hidden. */
  averages: Record<EvaluationQuestion, number> | null;
};

/** The newest semester first. The database limits lecturers to their own classes, and hides small groups. */
export const getEvaluationResults = cache(async (): Promise<EvaluationResultRow[]> => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("evaluation_results")).map((row) => ({
    classId: row.class_id,
    course: row.course,
    code: row.code,
    section: row.section,
    lecturer: row.lecturer_name,
    semesterId: row.semester_id,
    term: row.term,
    year: row.academic_year,
    students: row.students,
    responses: row.responses,
    isPublished: row.is_published,
    // The generated types do not know that these can be empty.
    averages:
      (row.preparation as number | null) === null
        ? null
        : {
            preparation: Number(row.preparation),
            clarity: Number(row.clarity),
            punctuality: Number(row.punctuality),
            fairness: Number(row.fairness),
            support: Number(row.support),
          },
  }));
});
