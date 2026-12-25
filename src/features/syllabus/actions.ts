"use server";

import { z } from "zod";

import { done, fail, firstIssue, signedInAs } from "@/features/learning/action-helpers";
import type { LearningResult } from "@/features/learning/schemas";
import { toLines } from "@/lib/academic/syllabus";
import { createServerSupabase } from "@/lib/supabase/server";

import { syllabusSchema } from "./schemas";

export async function saveSyllabus(input: unknown): Promise<LearningResult> {
  if (!(await signedInAs("lecturer"))) return fail("not_allowed");
  const parsed = syllabusSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const { classId, description, outcomes, readings, lectures, isPublished } = parsed.data;
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("save_syllabus", {
    p_class_id: classId,
    p_description: description,
    p_outcomes: toLines(outcomes),
    p_readings: toLines(readings),
    p_sessions: lectures,
    p_is_published: isPublished,
  });
  return error ? fail(error.message) : done();
}

export async function copySyllabus(classId: string, fromClassId: string): Promise<LearningResult> {
  if (!(await signedInAs("lecturer"))) return fail("not_allowed");
  if (![classId, fromClassId].every((id) => z.uuid().safeParse(id).success)) return fail("not_found");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("copy_syllabus", { p_class_id: classId, p_from_class_id: fromClassId });
  return error ? fail(error.message) : done();
}
