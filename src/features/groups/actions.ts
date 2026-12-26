"use server";

import { z } from "zod";

import { done, fail, firstIssue, orNull, resultArguments, signedInAs } from "@/features/learning/action-helpers";
import {
  groupReviewSchema,
  groupTaskSchema,
  type LearningError,
  type LearningResult,
} from "@/features/learning/schemas";
import type { Role } from "@/lib/auth/roles";
import { createServerSupabase } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createServerSupabase>>;
/** Checks the role and the IDs, then runs one database function, which checks everything else. */
async function run(
  role: Role | readonly Role[],
  ids: readonly string[],
  call: (supabase: Client) => PromiseLike<{ error: { message: string } | null }>,
): Promise<LearningResult> {
  if (!(await signedInAs(...[role].flat()))) return fail("not_allowed");
  if (!ids.every((id) => z.uuid().safeParse(id).success)) return fail("not_found");
  const { error } = await call(await createServerSupabase());
  return error ? fail(error.message) : done();
}

export async function createGroup(assignmentId: string): Promise<LearningResult> {
  return run("student", [assignmentId], (db) => db.rpc("create_group", { p_assignment_id: assignmentId }));
}

export async function joinGroup(groupId: string): Promise<LearningResult> {
  return run("student", [groupId], (db) => db.rpc("join_group", { p_group_id: groupId }));
}

export async function leaveGroup(assignmentId: string): Promise<LearningResult> {
  return run("student", [assignmentId], (db) => db.rpc("leave_group", { p_assignment_id: assignmentId }));
}

/** The target is the ID of a group, "new", or "none". */
export async function placeInGroup(assignmentId: string, studentId: string, target: string): Promise<LearningResult> {
  const groupId = target === "new" || target === "none" ? null : target;
  return run("lecturer", [assignmentId, studentId, ...(groupId === null ? [] : [groupId])], (db) =>
    db.rpc("place_in_group", {
      p_assignment_id: assignmentId,
      p_student_id: studentId,
      p_group_id: orNull(groupId),
      p_is_new: target === "new",
    }),
  );
}

export async function fillGroups(
  assignmentId: string,
): Promise<{ ok: true; count: number } | { ok: false; code: LearningError }> {
  let count = 0;
  const result = await run("lecturer", [assignmentId], async (db) => {
    const { data, error } = await db.rpc("fill_groups", { p_assignment_id: assignmentId });
    count = data ?? 0;
    return { error };
  });
  return result.ok ? { ok: true, count } : result;
}

/** An assistant of the class can prepare scores too. The database checks who it is. */
export async function reviewGroup(input: unknown): Promise<LearningResult> {
  const parsed = groupReviewSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const { groupId, feedback, scores } = parsed.data;
  return run(["lecturer", "student"], [groupId], (db) =>
    db.rpc("review_group", {
      p_group_id: groupId,
      p_feedback: feedback,
      p_scores: scores,
      ...resultArguments(parsed.data),
    }),
  );
}

export async function saveGroupTask(input: unknown): Promise<LearningResult> {
  const parsed = groupTaskSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const { groupId, taskId, title, assigneeId } = parsed.data;
  return run("student", [groupId], (db) =>
    db.rpc("save_group_task", {
      p_group_id: groupId,
      p_task_id: orNull(taskId),
      p_title: title,
      p_assignee_id: orNull(assigneeId),
    }),
  );
}

export async function setGroupTaskDone(taskId: string, isDone: boolean): Promise<LearningResult> {
  return run("student", [taskId], (db) =>
    db.rpc("set_group_task_done", { p_task_id: taskId, p_is_done: Boolean(isDone) }),
  );
}

export async function deleteGroupTask(taskId: string): Promise<LearningResult> {
  return run("student", [taskId], (db) => db.rpc("delete_group_task", { p_task_id: taskId }));
}
