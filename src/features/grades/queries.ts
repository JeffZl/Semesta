import "server-only";

import { getAssignments, getClassPeople } from "@/features/learning/queries";
import { isPastDue } from "@/lib/academic/assignments";
import { countAbsences, MAX_ABSENCES } from "@/lib/academic/attendance";
import { assignmentAverage, type ScoreParts } from "@/lib/academic/grades";
import type { Tables } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

type Answer<T> = { data: T | null; error: { code: string } | null };

/** Row Level Security already limits every read. A failed read shows the error page. */
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read grades: ${error?.code ?? "empty"}`);
  return data;
}

const SCORES = "assignment_score, uts_score, uas_score, final_score, letter" as const;
type ScoreRow = Pick<Tables<"grades">, "assignment_score" | "uts_score" | "uas_score" | "final_score" | "letter">;
const number = (value: number | null) => (value === null ? null : Number(value));
const partsOf = (row: ScoreRow | null | undefined): ScoreParts => ({
  assignment: number(row?.assignment_score ?? null),
  uts: number(row?.uts_score ?? null),
  uas: number(row?.uas_score ?? null),
});

export async function getGrading(classId: string) {
  const supabase = await createServerSupabase();
  const { data: row, error } = await supabase
    .from("classes")
    .select("weight_assignment, weight_uts, weight_uas, grades_published_at")
    .eq("id", classId)
    .single();
  if (error) throw new Error(`Could not read grades: ${error.code}`);
  return {
    weights: { assignment: row.weight_assignment, uts: row.weight_uts, uas: row.weight_uas },
    publishedAt: row.grades_published_at,
  };
}

export type BookRow = {
  studentId: string;
  name: string;
  nim: string | null;
  scores: ScoreParts;
  /** From the assignments. Null when nothing is due yet, or while this student's work waits to be graded. */
  suggestion: number | null;
  absences: number;
  isBlocked: boolean;
};

/** Every student of the class with their scores, for the lecturer and admins. */
export async function getBook(classId: string): Promise<BookRow[]> {
  const supabase = await createServerSupabase();
  const [people, assignments, grades, absent] = await Promise.all([
    getClassPeople(classId),
    getAssignments([classId]),
    supabase.from("enrollments").select(`student_id, grades(${SCORES})`).eq("class_id", classId),
    supabase
      .from("attendance")
      .select("student_id, status, class_sessions!inner(class_id, type)")
      .eq("class_sessions.class_id", classId)
      .eq("status", "absent"),
  ]);
  const saved = new Map(read(grades).map((row) => [row.student_id, row.grades]));
  const absences = read(absent);
  const now = new Date();
  const due = assignments.filter(({ dueAt }) => isPastDue(dueAt, now));

  return people.map(({ id, name, nim }) => {
    const work = due.flatMap(({ submissions }) => submissions.filter(({ studentId }) => studentId === id));
    const isWaiting = work.some(({ score }) => score === null);
    const count = countAbsences(
      absences
        .filter((row) => row.student_id === id)
        .map((row) => ({ type: row.class_sessions.type, status: row.status })),
    );
    return {
      studentId: id,
      name,
      nim,
      scores: partsOf(saved.get(id)),
      suggestion: isWaiting
        ? null
        : assignmentAverage(
            work.map(({ score }) => score!),
            due.length,
          ),
      absences: count,
      isBlocked: count > MAX_ABSENCES,
    };
  });
}

/** The student's own final grade. Row Level Security hides it until it is published. */
export async function getOwnGrade(classId: string) {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("grades")
    .select(`${SCORES}, enrollments!inner(class_id)`)
    .eq("enrollments.class_id", classId)
    .maybeSingle();
  if (error) throw new Error(`Could not read grades: ${error.code}`);
  return data && { scores: partsOf(data), final: number(data.final_score), letter: data.letter };
}
