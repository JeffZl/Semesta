"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { checkUpload, discardFile } from "@/features/files/storage";
import { pushSoon } from "@/features/push/deliver";
import { atJakarta, isIsoDate } from "@/lib/academic/dates";
import { parseScore } from "@/lib/academic/score";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toThesisError, type ThesisResult } from "./errors";

type Client = Awaited<ReturnType<typeof createServerSupabase>>;
type Answer = { data: unknown; error: { message: string; details?: string } | null };
const fail = (value: unknown): ThesisResult => ({ ok: false, code: toThesisError(value) });

/** Checks the role and the input, then runs one database function, which checks everything again. */
async function run<T>(
  role: Role,
  schema: z.ZodType<T>,
  input: unknown,
  save: (client: Client, data: T) => PromiseLike<Answer>,
): Promise<ThesisResult> {
  if ((await getProfile())?.role !== role) return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { error } = await save(await createServerSupabase(), parsed.data);
  if (error) {
    const lecturerId = z.uuid().safeParse(error.details);
    return {
      ok: false,
      code: toThesisError(error.message),
      ...(error.message === "lecturer_busy" && lecturerId.success ? { lecturerId: lecturerId.data } : {}),
    };
  }
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

/** The same with a file. A file that is no longer used is removed after the row has changed. */
async function runWithUpload<T extends { uploadId: string | null }>(
  schema: z.ZodType<T>,
  input: unknown,
  save: (client: Client, data: T) => PromiseLike<{ data: string | null; error: { message: string } | null }>,
): Promise<ThesisResult> {
  const profile = await getProfile();
  const uploadId = z.object({ uploadId: z.uuid() }).safeParse(input).data?.uploadId;
  if (profile?.role === "student" && uploadId) {
    const checked = await checkUpload(uploadId, profile.id);
    if (checked !== "ok") return fail(checked);
  }
  return run("student", schema, input, async (client, data) => {
    const saved = await save(client, data);
    if (!saved.error) await discardFile("theses", saved.data);
    return saved;
  });
}

const id = z.uuid({ error: "not_allowed" });
const text = (max: number, error: string) => z.string().trim().min(1, { error }).max(max, { error });
const note = text(1000, "note_required");
const optionalNote = z.string().trim().max(1000, { error: "note_required" });

const title = z.object({
  title: text(300, "title_required"),
  abstract: text(5000, "abstract_required"),
  supervisorId: z.uuid({ error: "supervisor_required" }),
});
export const submitTitle = async (input: unknown) =>
  run("student", title, input, (client, data) =>
    client.rpc("submit_thesis", {
      p_title: data.title,
      p_abstract: data.abstract,
      p_preferred_supervisor_id: data.supervisorId,
    }),
  );

const approval = z.object({
  thesisId: id,
  supervisorIds: z.array(z.uuid({ error: "supervisor_required" })).max(2, { error: "supervisor_required" }),
});
export const approveTitle = async (input: unknown) =>
  run("lecturer", approval, input, (client, data) =>
    client.rpc("review_thesis", {
      p_thesis_id: data.thesisId,
      p_is_approved: true,
      p_supervisor_ids: data.supervisorIds,
      p_note: "",
    }),
  );
export const returnTitle = async (thesisId: string, reason: string) =>
  run("lecturer", z.object({ thesisId: id, reason: note }), { thesisId, reason }, (client, data) =>
    client.rpc("review_thesis", {
      p_thesis_id: data.thesisId,
      p_is_approved: false,
      p_supervisor_ids: [],
      p_note: data.reason,
    }),
  );

const meeting = z.object({
  thesisId: id,
  logId: z.uuid().nullable(),
  supervisorId: z.uuid({ error: "supervisor_required" }),
  metOn: z.string().refine(isIsoDate, { error: "invalid_date" }),
  notes: text(2000, "notes_required"),
  uploadId: z.uuid().nullable(),
});
export const saveMeeting = async (input: unknown) =>
  runWithUpload(meeting, input, (client, data) =>
    client.rpc("save_guidance", {
      p_thesis_id: data.thesisId,
      // The generated types do not know that these two may be empty.
      p_log_id: data.logId as string,
      p_supervisor_id: data.supervisorId,
      p_met_on: data.metOn,
      p_notes: data.notes,
      p_upload_id: data.uploadId as string,
    }),
  );

export const confirmMeeting = async (logId: string, feedback: string) =>
  run("lecturer", z.object({ logId: id, feedback: optionalNote }), { logId, feedback }, (client, data) =>
    client.rpc("review_guidance", { p_log_id: data.logId, p_is_confirmed: true, p_feedback: data.feedback }),
  );
export const returnMeeting = async (logId: string, feedback: string) =>
  run("lecturer", z.object({ logId: id, feedback: note }), { logId, feedback }, (client, data) =>
    client.rpc("review_guidance", { p_log_id: data.logId, p_is_confirmed: false, p_feedback: data.feedback }),
  );

export const passSeminar = async (thesisId: string) =>
  run("lecturer", id, thesisId, (client, data) =>
    client.rpc("record_seminar", { p_thesis_id: data, p_is_passed: true, p_note: "" }),
  );
export const repeatSeminar = async (thesisId: string, reason: string) =>
  run("lecturer", z.object({ thesisId: id, reason: note }), { thesisId, reason }, (client, data) =>
    client.rpc("record_seminar", { p_thesis_id: data.thesisId, p_is_passed: false, p_note: data.reason }),
  );

export const approveDefense = async (thesisId: string) =>
  run("lecturer", id, thesisId, (client, data) => client.rpc("approve_defense", { p_thesis_id: data }));
export const registerDefense = async (thesisId: string) =>
  run("student", id, thesisId, (client, data) => client.rpc("register_defense", { p_thesis_id: data }));

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "invalid_time" });
const plan = z
  .object({
    thesisId: id,
    date: z.string().refine(isIsoDate, { error: "invalid_time" }),
    startTime: clock,
    endTime: clock,
    mode: z.enum(["onsite", "online"]),
    room: z.string().trim().max(100, { error: "room_required" }),
    meetingUrl: z.string().trim().max(500, { error: "meeting_url_required" }),
    examinerIds: z.array(z.uuid({ error: "examiners_required" })).length(2, { error: "examiners_required" }),
  })
  .refine(({ mode, room }) => mode === "online" || room !== "", { error: "room_required" })
  .refine(({ mode, meetingUrl }) => mode === "onsite" || /^https:\/\/\S+$/.test(meetingUrl), {
    error: "meeting_url_required",
  });
export const scheduleDefense = async (input: unknown) =>
  run("admin", plan, input, (client, data) =>
    client.rpc("schedule_defense", {
      p_thesis_id: data.thesisId,
      p_starts_at: atJakarta(data.date, data.startTime).toISOString(),
      p_ends_at: atJakarta(data.date, data.endTime).toISOString(),
      p_room: data.mode === "onsite" ? data.room : "",
      p_meeting_url: data.mode === "online" ? data.meetingUrl : "",
      p_examiner_ids: data.examinerIds,
    }),
  );

const score = z.object({
  defenseId: id,
  score: z.string().transform((value, context) => {
    const parsed = parseScore(value);
    if (typeof parsed === "number") return parsed;
    context.addIssue({ code: "custom", message: "invalid_score" });
    return z.NEVER;
  }),
});
export const saveDefenseScore = async (input: unknown) =>
  run("lecturer", score as z.ZodType<z.output<typeof score>>, input, (client, data) =>
    client.rpc("record_defense_score", { p_defense_id: data.defenseId, p_score: data.score }),
  );

const decision = z
  .object({
    defenseId: id,
    result: z.enum(["failed", "passed", "revisions"], { error: "result_mismatch" }),
    notes: z.string().trim().max(2000, { error: "note_required" }),
  })
  .refine(({ result, notes }) => result !== "revisions" || notes !== "", { error: "note_required" });
export const decideDefense = async (input: unknown) =>
  run("lecturer", decision, input, (client, data) =>
    client.rpc("decide_defense", {
      p_defense_id: data.defenseId,
      p_result: data.result,
      p_revision_notes: data.notes,
    }),
  );

export const confirmRevisions = async (thesisId: string) =>
  run("lecturer", id, thesisId, (client, data) => client.rpc("confirm_revisions", { p_thesis_id: data }));

const finalFile = z.object({ thesisId: id, uploadId: z.uuid({ error: "file_required" }) });
export const saveFinalFile = async (input: unknown) =>
  runWithUpload(finalFile, input, (client, data) =>
    client.rpc("submit_final_file", { p_thesis_id: data.thesisId, p_upload_id: data.uploadId }),
  );

export const publishThesisGrade = async (thesisId: string) =>
  run("lecturer", id, thesisId, (client, data) => client.rpc("publish_thesis_grade", { p_thesis_id: data }));

export const confirmGraduation = async (studentId: string) =>
  run("admin", id, studentId, (client, data) => client.rpc("confirm_graduation", { p_student_id: data }));
