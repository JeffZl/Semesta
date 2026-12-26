import "server-only";

import { cache } from "react";
import { z } from "zod";

import { createServerSupabase } from "@/lib/supabase/server";

import type { LiveKind } from "./schemas";

const NOT_ALLOWED = "not_allowed";
const failed = (error: { code: string }) => new Error(`Could not read the discussion: ${error.code}`);

/** True while the owner has stopped all posting. */
export const isPostingStopped = cache(async (): Promise<boolean> => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("posting_is_stopped");
  if (error) throw failed(error);
  return data;
});

/**
 * Changes whenever there is something new to show. Null when this person may not see it, or it is gone.
 * Read it before the posts themselves: then a post that arrives in between is still noticed.
 */
export async function getLiveVersion(kind: LiveKind, id: string | null): Promise<string | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("live_version", { p_kind: kind, p_id: id as string });
  if (error && error.message !== NOT_ALLOWED) throw failed(error);
  return error ? null : data;
}

export type Question = {
  id: string;
  title: string;
  body: string;
  author: string;
  isByLecturer: boolean;
  isByAssistant: boolean;
  answers: number;
  hasBestAnswer: boolean;
  lastAt: string;
};

export async function getQuestions(classId: string): Promise<Question[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("class_questions", { p_class_id: classId });
  if (error) throw failed(error);
  return data.map((row) => ({
    id: row.question_id,
    title: row.title,
    body: row.body,
    author: row.author_name,
    isByLecturer: row.author_role === "lecturer",
    isByAssistant: row.is_assistant,
    answers: row.answers,
    hasBestAnswer: row.has_best_answer,
    lastAt: row.last_at,
  }));
}

export type Post = {
  id: string;
  body: string;
  author: string;
  isByLecturer: boolean;
  isByAssistant: boolean;
  isMine: boolean;
  isBest: boolean;
  at: string;
};
export type Thread = { question: Post & { title: string }; answers: Post[] };

export async function getThread(classId: string, questionId: string): Promise<Thread | null> {
  if (!z.uuid().safeParse(questionId).success) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("discussion_thread", { p_class_id: classId, p_question_id: questionId });
  if (error) throw failed(error);
  const [first, ...answers] = data.map((row) => ({
    id: row.post_id,
    title: row.title,
    body: row.body,
    author: row.author_name,
    isByLecturer: row.author_role === "lecturer",
    isByAssistant: row.is_assistant,
    isMine: row.is_mine,
    isBest: row.is_best,
    at: row.posted_at,
  }));
  if (!first) return null;
  // The best answer comes first, and the others stay in the order they were written.
  return { question: first, answers: answers.toSorted((a, b) => Number(b.isBest) - Number(a.isBest)) };
}

export type GroupPost = { id: string; body: string; author: string; isMine: boolean; at: string };

export async function getGroupPosts(groupId: string): Promise<GroupPost[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("group_posts", { p_group_id: groupId });
  if (error) throw failed(error);
  return data.map((row) => ({
    id: row.post_id,
    body: row.body,
    author: row.author_name,
    isMine: row.is_mine,
    at: row.posted_at,
  }));
}
