"use server";

import { done, fail, firstIssue, signedInAs } from "@/features/learning/action-helpers";
import { rubricSchema, type LearningResult } from "@/features/learning/schemas";
import { rubricProblem } from "@/lib/academic/rubric";
import { createServerSupabase } from "@/lib/supabase/server";

/** Replaces the rubric of an assignment. An empty list removes it. */
export async function saveRubric(assignmentId: string, criteria: unknown): Promise<LearningResult> {
  if (!(await signedInAs("lecturer"))) return fail("not_allowed");
  const parsed = rubricSchema.safeParse({ assignmentId, criteria });
  if (!parsed.success) return firstIssue(parsed.error);
  const problem = parsed.data.criteria.length === 0 ? null : rubricProblem(parsed.data.criteria);
  if (problem) return fail(problem);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("save_rubric", {
    p_assignment_id: parsed.data.assignmentId,
    p_criteria: parsed.data.criteria,
  });
  return error ? fail(error.message) : done();
}
