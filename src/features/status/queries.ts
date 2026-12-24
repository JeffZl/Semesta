import "server-only";

import { cache } from "react";

import { rows } from "@/features/admin/queries";
import { getRecord } from "@/features/records/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import { statusRows, type StudentStatus } from "@/lib/academic/status";
import { createServerSupabase } from "@/lib/supabase/server";

/** Every semester since the student entered. Null when this person may not see the student. */
export const getStatusHistory = cache(async (studentId: string) => {
  const record = await getRecord(studentId);
  if (!record) return null;
  const supabase = await createServerSupabase();
  const semesters = rows(await supabase.rpc("status_history", { p_student_id: studentId })).map((row) => ({
    id: row.semester_id,
    term: row.term,
    year: row.academic_year,
    startsOn: row.starts_on,
    isActive: row.is_active,
    // The generated types do not know that these can be empty.
    status: row.status as StudentStatus | null,
    reason: row.reason as string | null,
    sksTaken: row.sks_taken,
  }));
  return {
    student: record.student,
    passed: record.passed,
    ipk: record.ipk,
    rows: statusRows(semesters, record.results),
  };
});
export type StatusHistory = NonNullable<Awaited<ReturnType<typeof getStatusHistory>>>;

/** Every student with the status of the active semester. For admins. */
export async function getStudentStatuses() {
  const semester = await getActiveSemester();
  const supabase = await createServerSupabase();
  const [students, statuses] = await Promise.all([
    supabase.from("students").select("id, nim, study_program_id, status, profiles!inner(full_name)").order("nim"),
    supabase
      .from("student_semesters")
      .select("student_id, status, reason")
      .eq("semester_id", semester?.id ?? "00000000-0000-0000-0000-000000000000"),
  ]);
  const now = new Map(rows(statuses).map((row) => [row.student_id, row]));
  return rows(students).map((row) => {
    const current = now.get(row.id);
    const hasLeft = row.status === "graduated" || row.status === "withdrawn";
    return {
      id: row.id,
      nim: row.nim,
      name: row.profiles.full_name,
      programId: row.study_program_id,
      standing: row.status,
      /** Null while an active student has no approved KRS yet. */
      status: current?.status ?? (hasLeft ? row.status : null),
      reason: current?.reason ?? null,
    };
  });
}
