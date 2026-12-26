import "server-only";

import { cache } from "react";
import { z } from "zod";

import { lecturerNames } from "@/features/schedule/queries";
import type { Term } from "@/lib/academic/semester";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

export type SyllabusSession = {
  number: number;
  type: "lecture" | "uts" | "uas";
  topic: string;
  goal: string;
  activity: string;
};
export type SyllabusContent = {
  description: string;
  outcomes: string[];
  readings: string[];
  isPublished: boolean;
  updatedAt: string;
  sessions: SyllabusSession[];
};
export type Syllabus = {
  classId: string;
  courseId: string;
  code: string;
  name: Json;
  sks: number;
  program: Json;
  section: string;
  lecturerName: string;
  term: Term;
  year: string;
  weights: { assignment: number; uts: number; uas: number };
  /** The final grades are published, so the plan cannot change anymore. */
  isFinal: boolean;
  /** Null without an RPS, and also when this person may not read it yet. */
  content: SyllabusContent | null;
};

const sessionsSchema = z.array(
  z.object({
    number: z.number(),
    type: z.enum(["lecture", "uts", "uas"]),
    topic: z.string(),
    goal: z.string(),
    activity: z.string(),
  }),
);

export const getSyllabus = cache(async (classId: string): Promise<Syllabus | null> => {
  if (!z.uuid().safeParse(classId).success) return null;
  const supabase = await createServerSupabase();
  const [found, plan] = await Promise.all([
    supabase
      .from("classes")
      .select(
        `id, course_id, section, lecturer_id, weight_assignment, weight_uts, weight_uas, grades_published_at,
         courses!inner(code, name, sks, study_programs!inner(name)), semesters!inner(term, academic_year)`,
      )
      .eq("id", classId)
      .maybeSingle(),
    supabase.rpc("class_syllabus", { p_class_id: classId }),
  ]);
  const error = found.error ?? plan.error;
  if (error) throw new Error(`Could not read the RPS: ${error.code}`);
  const row = found.data;
  if (!row) return null;
  const content = plan.data?.[0];
  return {
    classId: row.id,
    courseId: row.course_id,
    code: row.courses.code,
    name: row.courses.name,
    sks: row.courses.sks,
    program: row.courses.study_programs.name,
    section: row.section,
    lecturerName: (await lecturerNames([row.lecturer_id])).get(row.lecturer_id) ?? "",
    term: row.semesters.term,
    year: row.semesters.academic_year,
    weights: { assignment: row.weight_assignment, uts: row.weight_uts, uas: row.weight_uas },
    isFinal: row.grades_published_at !== null,
    content: content
      ? {
          description: content.description,
          outcomes: content.outcomes,
          readings: content.readings,
          isPublished: content.is_published,
          updatedAt: content.updated_at,
          sessions: sessionsSchema.parse(content.sessions ?? []),
        }
      : null,
  };
});

export type SyllabusSource = {
  classId: string;
  section: string;
  lecturerName: string;
  term: Term;
  year: string;
};

/** Other classes of the same course whose RPS this lecturer may read. The newest semester comes first. */
export async function getSyllabusSources(classId: string, courseId: string): Promise<SyllabusSource[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("class_syllabi")
    .select("class_id, classes!inner(section, course_id, lecturer_id, semesters!inner(term, academic_year, starts_on))")
    .eq("classes.course_id", courseId)
    .neq("class_id", classId);
  if (error) throw new Error(`Could not read other RPS: ${error.code}`);
  const names = await lecturerNames([...new Set(data.map((row) => row.classes.lecturer_id))]);
  return data
    .toSorted(
      (a, b) =>
        b.classes.semesters.starts_on.localeCompare(a.classes.semesters.starts_on) ||
        a.classes.section.localeCompare(b.classes.section),
    )
    .map((row) => ({
      classId: row.class_id,
      section: row.classes.section,
      lecturerName: names.get(row.classes.lecturer_id) ?? "",
      term: row.classes.semesters.term,
      year: row.classes.semesters.academic_year,
    }));
}
