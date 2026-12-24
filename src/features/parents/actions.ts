"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";

import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { CHILD_COOKIE, CHILD_COOKIE_OPTIONS } from "./child-cookie";
import { RELATIONSHIPS, toParentError, type ParentResult } from "./errors";

const fail = (value: unknown): ParentResult => ({ ok: false, code: toParentError(value) });
const isAdmin = async () => (await getProfile())?.role === "admin";

/** Remembers the child for all pages of the parent. */
export async function chooseChild(studentId: unknown): Promise<void> {
  const id = z.uuid().safeParse(studentId);
  if (!id.success || (await getProfile())?.role !== "parent") return;
  (await cookies()).set(CHILD_COOKIE, id.data, CHILD_COOKIE_OPTIONS);
}

const linkSchema = z
  .object({
    studentId: z.uuid({ error: "student_required" }),
    relationship: z.enum(RELATIONSHIPS, { error: "relationship_required" }),
    /** Empty for a new parent, who then needs a name. */
    parentId: z.union([z.literal(""), z.uuid()], { error: "parent_required" }),
    fullName: z.string().trim().max(200, { error: "name_required" }),
  })
  .refine(({ parentId, fullName }) => parentId !== "" || fullName !== "", { error: "name_required" });

export async function linkParent(input: unknown): Promise<ParentResult> {
  if (!(await isAdmin())) return fail("not_allowed");
  const parsed = linkSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { studentId, relationship, parentId, fullName } = parsed.data;
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("link_parent", {
    p_student_id: studentId,
    p_relationship: relationship,
    ...(parentId ? { p_parent_profile_id: parentId } : { p_full_name: fullName }),
  });
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function unlinkParent(linkId: unknown): Promise<ParentResult> {
  if (!(await isAdmin())) return fail("not_allowed");
  const id = z.uuid().safeParse(linkId);
  if (!id.success) return fail("not_found");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("unlink_parent", { p_link_id: id.data });
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return { ok: true };
}
