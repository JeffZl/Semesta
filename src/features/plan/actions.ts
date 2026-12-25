"use server";

import { revalidatePath } from "next/cache";

import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { planSchema, toPlanError, type PlanError } from "./schemas";

export type PlanResult = { ok: true } | { ok: false; code: PlanError };

/** Every change on the page saves the whole plan. It never touches a KRS or a grade. */
export async function savePlan(input: unknown): Promise<PlanResult> {
  if ((await getProfile())?.role !== "student") return { ok: false, code: "not_allowed" };
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "plan_invalid" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("save_course_plan", {
    p_items: parsed.data.map(({ courseId, semester, expected }) => ({ course_id: courseId, semester, expected })),
  });
  if (error) return { ok: false, code: toPlanError(error.message) };
  revalidatePath("/student/plan");
  return { ok: true };
}
