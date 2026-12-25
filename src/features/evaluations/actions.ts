"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { HIGHEST_ANSWER } from "@/lib/academic/evaluation";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toEvaluationError, type EvaluationResult } from "./errors";

const answer = z.coerce
  .number({ error: "evaluation_incomplete" })
  .int({ error: "evaluation_incomplete" })
  .min(1, { error: "evaluation_incomplete" })
  .max(HIGHEST_ANSWER, { error: "evaluation_incomplete" });
const schema = z.object({
  classId: z.uuid({ error: "not_allowed" }),
  preparation: answer,
  clarity: answer,
  punctuality: answer,
  fairness: answer,
  support: answer,
});

/** The database keeps who answered apart from the answers, and accepts one per class. */
export async function submitEvaluation(input: unknown): Promise<EvaluationResult> {
  const profile = await getProfile();
  if (profile?.role !== "student") return { ok: false, code: "not_allowed" };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, code: toEvaluationError(parsed.error.issues[0]?.message) };
  const values = parsed.data;
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("submit_evaluation", {
    p_class_id: values.classId,
    p_preparation: values.preparation,
    p_clarity: values.clarity,
    p_punctuality: values.punctuality,
    p_fairness: values.fairness,
    p_support: values.support,
  });
  if (error) return { ok: false, code: toEvaluationError(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}
