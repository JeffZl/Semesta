"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { checkUpload, discardFile, startUpload, type UploadTicket } from "@/features/files/storage";
import { pushSoon } from "@/features/push/deliver";
import { atJakarta } from "@/lib/academic/dates";
import type { Role } from "@/lib/auth/roles";
import { getProfile, type Profile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import {
  announcementSchema,
  assignmentSchema,
  materialSchema,
  reviewSchema,
  toLearningError,
  uploadSchema,
  withUpload,
  type LearningError,
  type LearningResult,
} from "./schemas";

const fail = (value: unknown): { ok: false; code: LearningError } => ({ ok: false, code: toLearningError(value) });
const firstIssue = (error: z.ZodError) => fail(error.issues[0]?.message);
/** The generated types do not know that these arguments may be empty. */
const orNull = (value: string | null | undefined) => (value || null) as string;

const signedInAs = async (...roles: Role[]): Promise<Profile | null> => {
  const profile = await getProfile();
  return profile && roles.includes(profile.role) ? profile : null;
};
const done = (): LearningResult => {
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
};

/** Step one of an upload: a link that accepts one file. The browser sends the file there itself. */
export async function requestUpload(
  input: unknown,
): Promise<{ ok: true; ticket: UploadTicket } | { ok: false; code: LearningError }> {
  if (!(await signedInAs("student", "lecturer", "admin"))) return fail("not_allowed");
  const parsed = uploadSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const { bucket, targetId, extension } = parsed.data;
  const started = await startUpload(bucket, targetId, extension);
  return started.ok ? started : fail(started.message);
}

export async function saveMaterial(input: unknown): Promise<LearningResult> {
  const profile = await signedInAs("lecturer");
  if (!profile) return fail("not_allowed");
  const parsed = materialSchema.and(withUpload).safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);

  const { materialId, sessionId, title, source, url, isPublished, uploadId } = parsed.data;
  if (uploadId) {
    const checked = await checkUpload(uploadId, profile.id);
    if (checked !== "ok") return fail(checked);
  }
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("save_material", {
    p_material_id: orNull(materialId),
    p_session_id: sessionId,
    p_title: title,
    p_url: orNull(source === "link" ? url : null),
    p_upload_id: orNull(source === "file" ? uploadId : null),
    p_is_published: isPublished,
  });
  if (error) return fail(error.message);
  await discardFile("materials", data);
  return done();
}

export async function deleteMaterial(materialId: string): Promise<LearningResult> {
  if (!(await signedInAs("lecturer"))) return fail("not_allowed");
  if (!z.uuid().safeParse(materialId).success) return fail("not_found");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("delete_material", { p_material_id: materialId });
  if (error) return fail(error.message);
  await discardFile("materials", data);
  return done();
}

export async function saveAssignment(input: unknown): Promise<LearningResult> {
  const profile = await signedInAs("lecturer");
  if (!profile) return fail("not_allowed");
  const parsed = assignmentSchema.and(withUpload).safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);

  const { uploadId, dueDate, dueTime, ...values } = parsed.data;
  if (uploadId) {
    const checked = await checkUpload(uploadId, profile.id);
    if (checked !== "ok") return fail(checked);
  }
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("save_assignment", {
    p_assignment_id: orNull(values.assignmentId),
    p_class_id: values.classId,
    p_session_id: orNull(values.sessionId),
    p_title: values.title,
    p_instructions: values.instructions,
    // A deadline of 23:59 lasts until that minute is over.
    p_due_at: new Date(atJakarta(dueDate, dueTime).getTime() + 59_000).toISOString(),
    p_allow_late: values.allowLate,
    p_upload_id: orNull(uploadId),
    p_remove_attachment: values.removeAttachment,
  });
  if (error) return fail(error.message);
  await discardFile("materials", data[0]?.unused_path ?? null);
  return done();
}

export async function deleteAssignment(assignmentId: string): Promise<LearningResult> {
  if (!(await signedInAs("lecturer"))) return fail("not_allowed");
  if (!z.uuid().safeParse(assignmentId).success) return fail("not_found");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("delete_assignment", { p_assignment_id: assignmentId });
  if (error) return fail(error.message);
  await discardFile("materials", data);
  return done();
}

export async function submitAssignment(input: unknown): Promise<LearningResult> {
  const profile = await signedInAs("student");
  if (!profile) return fail("not_allowed");
  const parsed = z.object({ assignmentId: z.uuid(), uploadId: z.uuid() }).safeParse(input);
  if (!parsed.success) return fail("file_required");

  const checked = await checkUpload(parsed.data.uploadId, profile.id);
  if (checked !== "ok") return fail(checked);
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("submit_assignment", {
    p_assignment_id: parsed.data.assignmentId,
    p_upload_id: parsed.data.uploadId,
  });
  if (error) return fail(error.message);
  await discardFile("submissions", data);
  return done();
}

export async function reviewSubmission(input: unknown): Promise<LearningResult> {
  if (!(await signedInAs("lecturer"))) return fail("not_allowed");
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("review_submission", {
    p_submission_id: parsed.data.submissionId,
    p_score: parsed.data.score,
    p_feedback: parsed.data.feedback,
  });
  return error ? fail(error.message) : done();
}

export async function publishScores(assignmentId: string): Promise<LearningResult> {
  if (!(await signedInAs("lecturer"))) return fail("not_allowed");
  if (!z.uuid().safeParse(assignmentId).success) return fail("not_found");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("publish_scores", { p_assignment_id: assignmentId });
  return error ? fail(error.message) : done();
}

export async function postAnnouncement(input: unknown): Promise<LearningResult> {
  if (!(await signedInAs("lecturer", "admin"))) return fail("not_allowed");
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const { scope, targetId, title, body } = parsed.data;
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("post_announcement", {
    p_scope: scope,
    p_class_id: orNull(scope === "class" ? targetId : null),
    p_study_program_id: orNull(scope === "program" ? targetId : null),
    p_title: title,
    p_body: body,
  });
  return error ? fail(error.message) : done();
}

export async function deleteAnnouncement(announcementId: string): Promise<LearningResult> {
  if (!(await signedInAs("lecturer", "admin"))) return fail("not_allowed");
  if (!z.uuid().safeParse(announcementId).success) return fail("not_found");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("delete_announcement", { p_announcement_id: announcementId });
  return error ? fail(error.message) : done();
}

/** Row Level Security limits this to the person's own notifications. */
export async function markAllRead(): Promise<LearningResult> {
  const profile = await getProfile();
  if (!profile) return fail("not_allowed");
  const supabase = await createServerSupabase();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("profile_id", profile.id)
    .is("read_at", null);
  return error ? fail(error.code) : done();
}
