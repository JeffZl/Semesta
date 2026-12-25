import "server-only";

import { rows } from "@/features/admin/queries";
import { createServiceSupabase } from "@/lib/supabase/service";

/** For the public page. Only call this after checking the signature of the code. */
export async function getCard(studentId: string) {
  const row = rows(await createServiceSupabase().rpc("student_card", { p_student_id: studentId }))[0];
  return row
    ? {
        name: row.full_name,
        nim: row.nim,
        program: row.program,
        degree: row.degree,
        entryYear: row.entry_year,
        status: row.status,
      }
    : null;
}
