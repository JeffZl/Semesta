"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { parseScore } from "@/lib/academic/score";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toServiceError, type ServiceResult } from "./errors";
import { isIntroduction, REQUEST_KINDS } from "./kinds";

const fail = (value: unknown): ServiceResult => ({ ok: false, code: toServiceError(value) });

/** Checks the role and the form, and lets the database decide the rest. */
async function run<T>(
  roles: readonly Role[],
  schema: z.ZodType<T>,
  input: unknown,
  call: (
    supabase: Awaited<ReturnType<typeof createServerSupabase>>,
    values: T,
  ) => PromiseLike<{ error: { message: string } | null }>,
): Promise<ServiceResult> {
  const profile = await getProfile();
  if (!profile || !roles.includes(profile.role)) return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { error } = await call(await createServerSupabase(), parsed.data);
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

const id = z.uuid({ error: "not_allowed" });
const required = (code: "reason_required" | "note_required", max: number) =>
  z.string({ error: code }).trim().min(1, { error: code }).max(max, { error: "too_long" });
const optional = (max: number) => z.string({ error: "not_allowed" }).trim().max(max, { error: "too_long" });

const requestSchema = z
  .object({
    kind: z.enum(REQUEST_KINDS, { error: "not_allowed" }),
    recipient: optional(200),
    city: optional(200),
    reason: required("reason_required", 1000),
  })
  .refine(({ kind, recipient, city }) => !isIntroduction(kind) || (recipient !== "" && city !== ""), {
    error: "recipient_required",
  });
export const requestService = async (input: unknown) =>
  run(["student"], requestSchema, input, (supabase, { kind, reason, recipient, city }) =>
    supabase.rpc("request_service", {
      p_kind: kind,
      p_reason: reason,
      p_recipient: recipient,
      p_recipient_city: city,
    }),
  );

export const withdrawRequest = async (requestId: unknown) =>
  run(["student"], id, requestId, (supabase, value) => supabase.rpc("withdraw_request", { p_request_id: value }));

const reviewSchema = z
  .object({ requestId: id, isApproved: z.boolean({ error: "not_allowed" }), note: optional(300) })
  .refine(({ isApproved, note }) => isApproved || note !== "", { error: "note_required" });
export const reviewRequest = async (input: unknown) =>
  run(["lecturer", "admin"], reviewSchema, input, (supabase, { requestId, isApproved, note }) =>
    supabase.rpc("review_request", { p_request_id: requestId, p_is_approved: isApproved, p_note: note }),
  );

const appealSchema = z.object({ classId: id, reason: required("reason_required", 1000) });
export const appealGrade = async (input: unknown) =>
  run(["student"], appealSchema, input, (supabase, { classId, reason }) =>
    supabase.rpc("appeal_grade", { p_class_id: classId, p_reason: reason }),
  );

const score = z.string({ error: "invalid_score" }).transform((text, context) => {
  const value = parseScore(text);
  if (typeof value === "number") return value;
  context.addIssue({ code: "custom", message: "invalid_score" });
  return z.NEVER;
});
const answerSchema = z.object({
  appealId: id,
  note: required("note_required", 1000),
  /** Null keeps the grade. */
  scores: z.object({ assignment: score, uts: score, uas: score }, { error: "invalid_score" }).nullable(),
});
export const answerAppeal = async (input: unknown) =>
  run(["lecturer"], answerSchema, input, (supabase, { appealId, note, scores }) =>
    supabase.rpc("answer_appeal", {
      p_appeal_id: appealId,
      p_note: note,
      ...(scores ? { p_scores: scores } : {}),
    }),
  );

const confirmSchema = z
  .object({ appealId: id, isConfirmed: z.boolean({ error: "not_allowed" }), note: optional(1000) })
  .refine(({ isConfirmed, note }) => isConfirmed || note !== "", { error: "note_required" });
export const confirmAppeal = async (input: unknown) =>
  run(["admin"], confirmSchema, input, (supabase, { appealId, isConfirmed, note }) =>
    supabase.rpc("confirm_appeal", { p_appeal_id: appealId, p_is_confirmed: isConfirmed, p_note: note }),
  );
