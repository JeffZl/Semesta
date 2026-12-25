"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { postBody } from "@/features/discussions/schemas";
import { done, fail, firstIssue, signedInAs } from "@/features/learning/action-helpers";
import type { LearningResult } from "@/features/learning/schemas";
import { createServerSupabase } from "@/lib/supabase/server";

export async function sendMessage(personId: string, text: string): Promise<LearningResult> {
  const body = postBody.safeParse(text);
  if (!body.success) return firstIssue(body.error);
  if (!(await signedInAs("student", "lecturer"))) return fail("not_allowed");
  if (!z.uuid().safeParse(personId).success) return fail("not_found");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("send_message", { p_person_id: personId, p_body: body.data });
  return error ? fail(error.message) : done();
}

/** Up to the last message on the screen, so one that arrives meanwhile stays unread. */
export async function readConversation(personId: string, until: string): Promise<void> {
  const isValid = z.uuid().safeParse(personId).success && !Number.isNaN(Date.parse(until));
  if (!isValid || !(await signedInAs("student", "lecturer"))) return;
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("read_conversation", { p_person_id: personId, p_until: until });
  if (!error) revalidatePath("/", "layout");
}
