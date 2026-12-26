"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toMbkmError, type MbkmResult } from "./errors";
import { applySchema, gradeSchema, reviewSchema, withdrawSchema } from "./schemas";

const fail = (value: unknown): MbkmResult => ({ ok: false, code: toMbkmError(value) });

/** Checks the role and the form, then runs one database function, which checks everything again. */
async function run<S extends z.ZodType>(
  roles: readonly Role[],
  schema: S,
  input: unknown,
  call: (
    supabase: Awaited<ReturnType<typeof createServerSupabase>>,
    values: z.output<S>,
  ) => PromiseLike<{ error: { message: string } | null }>,
): Promise<MbkmResult> {
  const role = (await getProfile())?.role;
  if (!role || !roles.includes(role)) return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { error } = await call(await createServerSupabase(), parsed.data);
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

export const applyForMbkm = async (input: unknown) =>
  run(["student"], applySchema, input, (supabase, values) =>
    supabase.rpc("submit_mbkm", {
      p_kind: values.kind,
      p_place: values.place,
      p_location: values.location,
      p_plan: values.plan,
      p_course_ids: values.courseIds,
    }),
  );

export const withdrawMbkm = async (input: unknown) =>
  run(["student"], withdrawSchema, input, (supabase, { mbkmId }) =>
    supabase.rpc("withdraw_mbkm", { p_mbkm_id: mbkmId }),
  );

/** The database knows whose turn it is: the dosen wali first, then an admin. */
export const reviewMbkm = async (input: unknown) =>
  run(["lecturer", "admin"], reviewSchema, input, (supabase, values) =>
    supabase.rpc("review_mbkm", {
      p_mbkm_id: values.mbkmId,
      p_is_approved: values.isApproved,
      p_note: values.note,
      ...(values.supervisorId && { p_supervisor_id: values.supervisorId }),
    }),
  );

export const gradeMbkm = async (input: unknown) =>
  run(["lecturer"], gradeSchema, input, (supabase, { mbkmId, scores }) =>
    supabase.rpc("grade_mbkm", { p_mbkm_id: mbkmId, p_scores: scores }),
  );
