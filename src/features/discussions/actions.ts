"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { done, fail, firstIssue, orNull, signedInAs } from "@/features/learning/action-helpers";
import type { LearningResult } from "@/features/learning/schemas";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { postBody, questionSchema } from "./schemas";

type Client = Awaited<ReturnType<typeof createServerSupabase>>;
type Answer = PromiseLike<{ error: { message: string } | null }>;

/** Checks the role and the IDs, then runs one database function, which checks everything else. */
async function run(
  roles: readonly ("student" | "lecturer")[],
  ids: readonly string[],
  call: (supabase: Client) => Answer,
): Promise<LearningResult> {
  if (!(await signedInAs(...roles))) return fail("not_allowed");
  if (!ids.every((id) => z.uuid().safeParse(id).success)) return fail("not_found");
  const { error } = await call(await createServerSupabase());
  return error ? fail(error.message) : done();
}
const EVERYONE = ["student", "lecturer"] as const;

export async function askQuestion(input: unknown): Promise<LearningResult> {
  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const { classId, title, body } = parsed.data;
  return run(EVERYONE, [classId], (db) =>
    db.rpc("ask_question", { p_class_id: classId, p_title: title, p_body: body }),
  );
}

export async function answerQuestion(questionId: string, text: string): Promise<LearningResult> {
  const body = postBody.safeParse(text);
  if (!body.success) return firstIssue(body.error);
  return run(EVERYONE, [questionId], (db) =>
    db.rpc("answer_question", { p_question_id: questionId, p_body: body.data }),
  );
}

/** Without an answer, the mark is taken away. */
export async function chooseBestAnswer(questionId: string, answerId: string | null): Promise<LearningResult> {
  return run(EVERYONE, [questionId, ...(answerId === null ? [] : [answerId])], (db) =>
    db.rpc("choose_best_answer", { p_question_id: questionId, p_answer_id: orNull(answerId) }),
  );
}

export async function postToGroup(groupId: string, text: string): Promise<LearningResult> {
  const body = postBody.safeParse(text);
  if (!body.success) return firstIssue(body.error);
  return run(["student"], [groupId], (db) => db.rpc("post_to_group", { p_group_id: groupId, p_body: body.data }));
}

export async function deletePost(postId: string): Promise<LearningResult> {
  return run(EVERYONE, [postId], (db) => db.rpc("delete_post", { p_post_id: postId }));
}

/** The notifications about a page are read once the page itself has been seen. */
export async function markPageSeen(href: string): Promise<void> {
  const profile = await getProfile();
  if (!profile || typeof href !== "string" || href.length > 300) return;
  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("profile_id", profile.id)
    .eq("href", href)
    .is("read_at", null)
    .select("id");
  if (data && data.length > 0) revalidatePath("/", "layout");
}
