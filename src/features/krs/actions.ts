"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { choicesSchema, joinSchema, reviewSchema, toKrsError, type KrsError } from "./schemas";

export type KrsResult = { ok: true } | { ok: false; code: KrsError; classId?: string };

const failure = (error: { message: string; details?: string | null }): KrsResult => {
  const classId = z.uuid().safeParse(error.details);
  return { ok: false, code: toKrsError(error.message), ...(classId.success && { classId: classId.data }) };
};

/** Every change on the page is saved. The database checks that the classes are offered to this student now. */
export async function saveKrs(input: unknown): Promise<KrsResult> {
  if ((await getProfile())?.role !== "student") return { ok: false, code: "not_allowed" };
  const classIds = choicesSchema.safeParse(input);
  if (!classIds.success) return { ok: false, code: "class_not_offered" };

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("save_krs_draft", { p_class_ids: classIds.data });
  return error ? failure(error) : { ok: true };
}

/** Saves what is on screen first, so the student submits exactly what they see. */
export async function submitKrs(input: unknown): Promise<KrsResult> {
  if ((await getProfile())?.role !== "student") return { ok: false, code: "not_allowed" };
  const classIds = choicesSchema.safeParse(input);
  if (!classIds.success) return { ok: false, code: "class_not_offered" };

  const supabase = await createServerSupabase();
  const saved = await supabase.rpc("save_krs_draft", { p_class_ids: classIds.data });
  if (saved.error) return failure(saved.error);
  const { error } = await supabase.rpc("submit_krs", { p_krs_id: saved.data });
  // Also after a refusal: someone else may have taken the last seat, and the page should show it.
  pushSoon();
  revalidatePath("/", "layout");
  return error ? failure(error) : { ok: true };
}

/** The database checks that the class is full and that this student could take it. */
export async function joinWaitlist(input: unknown): Promise<KrsResult> {
  if ((await getProfile())?.role !== "student") return { ok: false, code: "not_allowed" };
  const parsed = joinSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "class_not_offered" };

  const { classId, choices } = parsed.data;
  const supabase = await createServerSupabase();
  if (choices) {
    const saved = await supabase.rpc("save_krs_draft", { p_class_ids: choices });
    if (saved.error) return failure(saved.error);
  }
  const { error } = await supabase.rpc("join_waitlist", { p_class_id: classId });
  // Also after a refusal: a seat may just have come free.
  revalidatePath("/", "layout");
  return error ? { ok: false, code: toKrsError(error.message), classId } : { ok: true };
}

export async function leaveWaitlist(input: unknown): Promise<KrsResult> {
  if ((await getProfile())?.role !== "student") return { ok: false, code: "not_allowed" };
  const classId = z.uuid().safeParse(input);
  if (!classId.success) return { ok: false, code: "class_not_offered" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("leave_waitlist", { p_class_id: classId.data });
  if (error) return failure(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** The database checks that the student is an advisee of this lecturer. */
export async function reviewKrs(input: unknown): Promise<KrsResult> {
  if ((await getProfile())?.role !== "lecturer") return { ok: false, code: "not_allowed" };
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: toKrsError(parsed.error.issues[0]?.message) };

  const { krsId, decision, note } = parsed.data;
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("review_krs", { p_krs_id: krsId, p_decision: decision, p_note: note });
  if (error) return failure(error);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}
