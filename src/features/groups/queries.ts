import "server-only";

import { cache } from "react";
import { z } from "zod";

import { createServerSupabase } from "@/lib/supabase/server";

const members = z.array(z.object({ id: z.string(), name: z.string() }));
export type GroupMember = z.infer<typeof members>[number];
export type ProjectGroup = {
  id: string;
  number: number;
  isMine: boolean;
  hasSubmitted: boolean;
  /** Only for the group itself, the lecturer, and admins. */
  submittedAt: string | null;
  submittedBy: string | null;
  members: GroupMember[];
};

export const getGroups = cache(async (assignmentId: string): Promise<ProjectGroup[]> => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("project_groups_of", { p_assignment_id: assignmentId });
  if (error) throw new Error(`Could not read the groups: ${error.code}`);
  return data.map((row) => ({
    id: row.group_id,
    number: row.number,
    isMine: row.is_mine,
    hasSubmitted: row.has_submitted,
    submittedAt: row.submitted_at,
    submittedBy: row.submitted_by_name,
    members: members.parse(row.members),
  }));
});

export type GroupTask = { id: string; title: string; assigneeId: string | null; isDone: boolean };

/** Row Level Security limits this to the group itself, the lecturer, and admins. */
export async function getGroupTasks(groupId: string): Promise<GroupTask[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("group_tasks")
    .select("id, title, assignee_id, done_at")
    .eq("group_id", groupId)
    .order("created_at")
    .order("id");
  if (error) throw new Error(`Could not read the to-do list: ${error.code}`);
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    assigneeId: row.assignee_id,
    isDone: row.done_at !== null,
  }));
}
