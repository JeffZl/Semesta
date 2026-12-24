"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { checkUpload } from "@/features/files/storage";
import { toLearningError, type LearningResult } from "@/features/learning/schemas";
import { pushSoon } from "@/features/push/deliver";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

const fail = (value: unknown): LearningResult => ({ ok: false, code: toLearningError(value) });
const done = (): LearningResult => {
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
};

const request = z.object({
  sessionId: z.uuid({ error: "not_allowed" }),
  reason: z.string().trim().min(1, { error: "reason_required" }).max(1000, { error: "reason_required" }),
  uploadId: z.uuid({ error: "file_required" }),
});

export async function requestLeave(input: unknown): Promise<LearningResult> {
  const profile = await getProfile();
  if (profile?.role !== "student") return fail("not_allowed");
  const parsed = request.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);

  const checked = await checkUpload(parsed.data.uploadId, profile.id);
  if (checked !== "ok") return fail(checked);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("request_leave", {
    p_session_id: parsed.data.sessionId,
    p_reason: parsed.data.reason,
    p_upload_id: parsed.data.uploadId,
  });
  return error ? fail(error.message) : done();
}

const review = z.object({
  requestId: z.uuid({ error: "not_allowed" }),
  decision: z.enum(["approved", "rejected"], { error: "not_allowed" }),
  note: z.string().trim().max(1000, { error: "too_long" }),
});

export async function reviewLeave(input: unknown): Promise<LearningResult> {
  if ((await getProfile())?.role !== "lecturer") return fail("not_allowed");
  const parsed = review.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("review_leave", {
    p_request_id: parsed.data.requestId,
    p_decision: parsed.data.decision,
    p_note: parsed.data.note,
  });
  return error ? fail(error.message) : done();
}
