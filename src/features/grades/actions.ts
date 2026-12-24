"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toGradeError, type GradeResult } from "./errors";

const fail = (value: unknown): GradeResult => ({ ok: false, code: toGradeError(value) });
const isSignedInAs = async (role: Role) => (await getProfile())?.role === role;
type Client = Awaited<ReturnType<typeof createServerSupabase>>;

/** Checks the role and the input, then runs one database function, which checks everything again. */
async function run<T>(
  role: Role,
  schema: z.ZodType<T>,
  input: unknown,
  save: (client: Client, data: T) => PromiseLike<{ error: { message: string } | null }>,
): Promise<GradeResult> {
  if (!(await isSignedInAs(role))) return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { error } = await save(await createServerSupabase(), parsed.data);
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

const id = z.uuid({ error: "not_allowed" });
const weight = z.number({ error: "weights_not_100" }).int({ error: "weights_not_100" }).min(0, {
  error: "weights_not_100",
});
const weights = z
  .object({ classId: id, assignment: weight, uts: weight, uas: weight })
  .refine(({ assignment, uts, uas }) => assignment + uts + uas === 100, { error: "weights_not_100" });

export const saveWeights = async (input: unknown) =>
  run("lecturer", weights, input, (client, data) =>
    client.rpc("set_class_weights", {
      p_class_id: data.classId,
      p_assignment: data.assignment,
      p_uts: data.uts,
      p_uas: data.uas,
    }),
  );

const score = z.number({ error: "invalid_score" }).min(0, { error: "invalid_score" }).max(100, {
  error: "invalid_score",
});
const scores = z.object({
  classId: id,
  rows: z
    .array(z.object({ student_id: id, assignment: score.nullable(), uts: score.nullable(), uas: score.nullable() }))
    .max(200, { error: "not_allowed" }),
});

export const saveScores = async (input: unknown) =>
  run("lecturer", scores, input, (client, data) =>
    client.rpc("save_grades", { p_class_id: data.classId, p_scores: data.rows }),
  );

export const publishGrades = async (classId: string) =>
  run("lecturer", id, classId, (client, data) => client.rpc("publish_grades", { p_class_id: data }));

const reopening = z.object({
  classId: id,
  reason: z.string().trim().min(1, { error: "reason_required" }).max(300, { error: "reason_required" }),
});
export const reopenGrades = async (input: unknown) =>
  run("admin", reopening, input, (client, data) =>
    client.rpc("reopen_grades", { p_class_id: data.classId, p_reason: data.reason }),
  );

const message = z.object({
  classId: id,
  studentId: id,
  note: z.string().trim().min(1, { error: "note_required" }).max(300, { error: "note_required" }),
});
export const messageStudent = async (input: unknown) =>
  run("lecturer", message, input, (client, data) =>
    client.rpc("remind_student", { p_class_id: data.classId, p_student_id: data.studentId, p_note: data.note }),
  );
