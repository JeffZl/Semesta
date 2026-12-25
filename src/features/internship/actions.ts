"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { checkUpload, discardFile } from "@/features/files/storage";
import { pushSoon } from "@/features/push/deliver";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toInternshipError, type InternshipResult } from "./errors";
import {
  approvalSchema,
  entrySchema,
  gradeSchema,
  placeSchema,
  reportSchema,
  returnSchema,
  reviewSchema,
} from "./schemas";

const fail = (value: unknown): InternshipResult => ({ ok: false, code: toInternshipError(value) });

/** Checks the role and the form, then runs one database function, which checks everything again. */
async function run<S extends z.ZodType>(
  role: Role,
  schema: S,
  input: unknown,
  call: (
    supabase: Awaited<ReturnType<typeof createServerSupabase>>,
    values: z.output<S>,
  ) => PromiseLike<{ error: { message: string } | null }>,
): Promise<InternshipResult> {
  if ((await getProfile())?.role !== role) return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { error } = await call(await createServerSupabase(), parsed.data);
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

export const submitPlace = async (input: unknown) =>
  run("student", placeSchema, input, (supabase, values) =>
    supabase.rpc("submit_internship", {
      p_enrollment_id: values.enrollmentId,
      p_place: values.place,
      p_location: values.location,
      p_plan: values.plan,
      p_mentor_name: values.mentor,
      p_starts_on: values.startsOn,
      p_ends_on: values.endsOn,
    }),
  );

export const approvePlace = async (input: unknown) =>
  run("lecturer", approvalSchema, input, (supabase, { internshipId, supervisorId }) =>
    supabase.rpc("review_internship", {
      p_internship_id: internshipId,
      p_is_approved: true,
      p_supervisor_id: supervisorId,
      p_note: "",
    }),
  );
export const returnPlace = async (internshipId: string, note: string) =>
  run("lecturer", returnSchema, { internshipId, note }, (supabase, values) =>
    supabase.rpc("review_internship", {
      p_internship_id: values.internshipId,
      p_is_approved: false,
      // The generated types do not know that this may be empty.
      p_supervisor_id: null as unknown as string,
      p_note: values.note,
    }),
  );

export const saveEntry = async (input: unknown) =>
  run("student", entrySchema, input, (supabase, values) =>
    supabase.rpc("save_logbook_entry", {
      p_internship_id: values.internshipId,
      p_log_id: values.entryId as string,
      p_worked_on: values.workedOn,
      p_activity: values.activity,
    }),
  );
export const reviewEntries = async (input: unknown) =>
  run("lecturer", reviewSchema, input, (supabase, values) =>
    supabase.rpc("review_logbook", {
      p_internship_id: values.internshipId,
      p_log_ids: values.entryIds,
      p_is_confirmed: values.isConfirmed,
      p_feedback: values.note,
    }),
  );
export const returnEntry = async (internshipId: string, entryId: string, note: string) =>
  reviewEntries({ internshipId, entryIds: [entryId], isConfirmed: false, note });

/** The server looks at the file first. The one it replaces is removed after the row has changed. */
export async function saveReport(input: unknown): Promise<InternshipResult> {
  const profile = await getProfile();
  const uploadId = reportSchema.safeParse(input).data?.uploadId;
  if (profile?.role === "student" && uploadId) {
    const checked = await checkUpload(uploadId, profile.id);
    if (checked !== "ok") return fail(checked);
  }
  return run("student", reportSchema, input, async (supabase, values) => {
    const saved = await supabase.rpc("submit_internship_report", {
      p_internship_id: values.internshipId,
      p_upload_id: values.uploadId,
    });
    if (!saved.error) await discardFile("internships", saved.data);
    return saved;
  });
}
export const returnReport = async (internshipId: string, note: string) =>
  run("lecturer", returnSchema, { internshipId, note }, (supabase, values) =>
    supabase.rpc("return_internship_report", { p_internship_id: values.internshipId, p_note: values.note }),
  );

export const gradeInternship = async (input: unknown) =>
  run("lecturer", gradeSchema, input, (supabase, values) =>
    supabase.rpc("grade_internship", {
      p_internship_id: values.internshipId,
      p_field_score: values.field,
      p_supervisor_score: values.supervisor,
    }),
  );
