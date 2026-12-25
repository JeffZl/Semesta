"use server";

import { z } from "zod";

import { done, fail, firstIssue, signedInAs } from "@/features/learning/action-helpers";
import type { LearningResult } from "@/features/learning/schemas";
import { LONGEST_JOURNAL, LONGEST_JOURNAL_NOTE } from "@/lib/academic/journal";
import { createServerSupabase } from "@/lib/supabase/server";

const journalSchema = z.object({
  sessionId: z.uuid({ error: "not_allowed" }),
  taught: z.string().trim().min(1, { error: "body_required" }).max(LONGEST_JOURNAL, { error: "too_long" }),
  note: z.string().trim().max(LONGEST_JOURNAL_NOTE, { error: "too_long" }),
});

/** The database checks that the class belongs to the lecturer, and the time. */
export async function saveJournal(input: unknown): Promise<LearningResult> {
  if (!(await signedInAs("lecturer"))) return fail("not_allowed");
  const parsed = journalSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("save_journal", {
    p_session_id: parsed.data.sessionId,
    p_taught: parsed.data.taught,
    p_note: parsed.data.note,
  });
  return error ? fail(error.message) : done();
}
