import "server-only";

import { cache } from "react";
import { z } from "zod";

import { getMbkms } from "@/features/mbkm/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import {
  bestAttempts,
  blockedCourses,
  cumulativeGpa,
  passedSks,
  semesterGpa,
  semesterSummaries,
  type Attempt,
} from "@/lib/academic/grades";
import type { Term } from "@/lib/academic/semester";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

type Answer<T> = { data: T | null; error: { code: string; message: string } | null };

/** The database decides who may see a student's results. A failed read shows the error page. */
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read results: ${error?.code ?? "empty"}`);
  return data;
}

export type Result = Attempt & {
  semesterId: string;
  code: string;
  name: Json;
  letter: string;
  term: Term;
  year: string;
};

/** Everything a KHS or transcript shows. Null when this person may not see the student. */
export const getRecord = cache(async (studentId: string) => {
  if (!z.uuid().safeParse(studentId).success) return null;
  const supabase = await createServerSupabase();
  const [identity, record, unfinished] = await Promise.all([
    supabase.rpc("student_identity", { p_student_id: studentId }),
    supabase.rpc("student_record", { p_student_id: studentId }),
    supabase.rpc("thesis_in_progress", { p_student_id: studentId }),
  ]);
  if (identity.error?.message === "not_allowed" || identity.data?.length === 0) return null;
  const student = read(identity)[0]!;
  const results = read(record).map((row): Result => ({
    courseId: row.course_id,
    semesterId: row.semester_id,
    code: row.code,
    name: row.name,
    sks: row.sks,
    points: Number(row.points),
    letter: row.letter,
    semesterStartsOn: row.starts_on,
    isShort: row.term === "antara",
    term: row.term,
    year: row.academic_year,
  }));
  const summaries = semesterSummaries(results);
  // A thesis or an internship that was not finished in its semester. It is shown, but stays out of the IPS and IPK.
  const inProgress = read(unfinished).map((row) => ({
    courseId: row.course_id,
    semesterId: row.semester_id,
    code: row.code,
    name: row.name,
    sks: row.sks,
    semesterStartsOn: row.starts_on,
    term: row.term,
    year: row.academic_year,
  }));
  const startsOn = new Set([...summaries.map((row) => row.startsOn), ...inProgress.map((row) => row.semesterStartsOn)]);
  return {
    student: {
      id: studentId,
      name: student.full_name,
      nim: student.nim,
      program: student.program,
      faculty: student.faculty,
      degree: student.degree,
      // The generated types do not know that a student may have no advisor.
      advisor: student.advisor as string | null,
    },
    results,
    /** The newest first. */
    semesters: [...startsOn]
      .toSorted()
      .toReversed()
      .map((start) => {
        const own = results.filter(({ semesterStartsOn }) => semesterStartsOn === start);
        const unfinishedHere = inProgress.filter(({ semesterStartsOn }) => semesterStartsOn === start);
        const { semesterId, term, year } = (own[0] ?? unfinishedHere[0])!;
        const summary = summaries.find((row) => row.startsOn === start);
        return {
          id: semesterId,
          term,
          year,
          results: own,
          inProgress: unfinishedHere,
          sks: [...own, ...unfinishedHere].reduce((sum, { sks }) => sum + sks, 0),
          passedSks: summary?.passedSks ?? 0,
          gpa: summary?.gpa ?? null,
          cumulativeGpa: cumulativeGpa(results.filter(({ semesterStartsOn }) => semesterStartsOn <= start)),
        };
      }),
    best: [...bestAttempts(results).values()] as Result[],
    ipk: cumulativeGpa(results),
    passed: passedSks(results),
  };
});
export type StudentRecord = NonNullable<Awaited<ReturnType<typeof getRecord>>>;

export async function getOwnStudentId(profileId: string): Promise<string | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("students").select("id").eq("profile_id", profileId).maybeSingle();
  if (error) throw new Error(`Could not read the student: ${error.code}`);
  return data?.id ?? null;
}

/** Courses of the active semester whose grade is not published yet. Only for the student, who may read them. */
export async function getPendingCourses(studentId: string): Promise<Json[]> {
  const semester = await getActiveSemester();
  if (!semester) return [];
  const supabase = await createServerSupabase();
  const mbkms = await getMbkms(studentId);
  const replaced = mbkms
    .filter((row) => row.semesterId === semester.id && row.status === "active")
    .flatMap((row) => row.courses.map(({ name }) => name));
  const taken = read(
    await supabase
      .from("enrollments")
      .select("grades(points), classes!inner(semester_id, grades_published_at, courses(name))")
      .eq("student_id", studentId)
      .eq("classes.semester_id", semester.id)
      .is("classes.grades_published_at", null),
  )
    // A thesis or an internship has its own grade, while its class is never published.
    .filter((row) => !row.grades?.points)
    .map((row) => row.classes.courses.name);
  return [...taken, ...replaced];
}

/** Failed courses that are not passed yet, with the names of the courses they block. */
export async function getFailedCourses(record: StudentRecord) {
  const supabase = await createServerSupabase();
  const rules = read(await supabase.from("course_prerequisites").select("course_id, required_course_id"));
  const failed = blockedCourses(
    record.results,
    rules.map((row) => ({ courseId: row.course_id, requiredCourseId: row.required_course_id })),
  );
  const ids = failed.flatMap(({ blocks }) => blocks);
  const names = ids.length === 0 ? [] : read(await supabase.from("courses").select("id, name").in("id", ids));
  return failed.map(({ courseId, blocks }) => ({
    course: record.best.find((result) => result.courseId === courseId)!,
    blocks: names.filter(({ id }) => blocks.includes(id)).map(({ name }) => name),
  }));
}

const advised = z.array(
  z.object({
    courseId: z.string(),
    sks: z.number(),
    points: z.number(),
    semesterStartsOn: z.string(),
    isShort: z.boolean(),
  }),
);

/** The IPS of the latest regular semester with grades, for every student this lecturer advises. */
export async function getAdviseeGpas(): Promise<Map<string, { gpa: number; startsOn: string }>> {
  const supabase = await createServerSupabase();
  return new Map(
    read(await supabase.rpc("advisee_results")).flatMap((row) => {
      const attempts = advised.parse(row.results).filter(({ isShort }) => !isShort);
      const startsOn = attempts
        .map(({ semesterStartsOn }) => semesterStartsOn)
        .toSorted()
        .at(-1);
      return startsOn ? [[row.student_id, { startsOn, gpa: semesterGpa(attempts, startsOn)! }] as const] : [];
    }),
  );
}
