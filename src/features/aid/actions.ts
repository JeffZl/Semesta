"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { addDays, atJakarta, isIsoDate } from "@/lib/academic/dates";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { rupiah } from "@/lib/rupiah";
import { createServerSupabase } from "@/lib/supabase/server";

import { toAidError, type AidResult } from "./errors";

type Client = Awaited<ReturnType<typeof createServerSupabase>>;
const fail = (value: unknown) => ({ ok: false as const, code: toAidError(value) });

/** Checks the role and the form, and lets the database decide the rest. */
async function run<T>(
  role: Role,
  schema: z.ZodType<T>,
  input: unknown,
  call: (client: Client, values: T) => PromiseLike<{ error: { message: string } | null }>,
): Promise<AidResult> {
  if ((await getProfile())?.role !== role) return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { error } = await call(await createServerSupabase(), parsed.data);
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

const id = z.uuid({ error: "not_allowed" });
const reason = z
  .string({ error: "reason_required" })
  .trim()
  .min(1, { error: "reason_required" })
  .max(1000, { error: "reason_required" });
const note = z.string({ error: "note_required" }).trim().max(1000, { error: "note_required" });
const whole = (code: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, { error: code })
    .transform(Number);

// Scholarships ---------------------------------------------------------------------------------------

const scholarship = z.object({
  id: id.nullable(),
  title: z.string().trim().min(1, { error: "title_required" }).max(150, { error: "title_required" }),
  description: z.string().trim().max(1000, { error: "description_too_long" }),
  percent: whole("invalid_percent"),
  quota: whole("invalid_quota"),
  // People write 3,25 or 3.25.
  minimumGpa: z
    .string()
    .trim()
    .regex(/^[0-4]([.,]\d{1,2})?$/, { error: "invalid_gpa" })
    .transform((value) => Number(value.replace(",", "."))),
  closesOn: z.string().refine(isIsoDate, { error: "invalid_date" }),
});

export async function saveScholarship(input: unknown): Promise<AidResult> {
  return run("admin", scholarship, input, (client, values) =>
    client.rpc("save_scholarship", {
      // The generated types do not know that this may be empty.
      p_scholarship_id: values.id as string,
      p_title: values.title,
      p_description: values.description,
      p_percent: values.percent,
      p_quota: values.quota,
      p_minimum_gpa: values.minimumGpa,
      p_closes_at: atJakarta(addDays(values.closesOn, 1), "00:00").toISOString(),
    }),
  );
}

export async function deleteScholarship(input: unknown): Promise<AidResult> {
  return run("admin", id, input, (client, value) => client.rpc("delete_scholarship", { p_scholarship_id: value }));
}

export async function applyForScholarship(input: unknown): Promise<AidResult> {
  return run("student", z.object({ id, reason }), input, (client, values) =>
    client.rpc("apply_for_scholarship", { p_scholarship_id: values.id, p_reason: values.reason }),
  );
}

export async function withdrawScholarship(input: unknown): Promise<AidResult> {
  return run("student", id, input, (client, value) =>
    client.rpc("withdraw_scholarship_application", { p_application_id: value }),
  );
}

/** A yes may come without a note. A no always says why. */
const decision = z
  .object({ id, isYes: z.boolean({ error: "not_allowed" }), note })
  .refine(({ isYes, note: text }) => isYes || text !== "", { error: "note_required" });

export async function reviewScholarship(input: unknown): Promise<AidResult> {
  return run("admin", decision, input, (client, values) =>
    client.rpc("review_scholarship", {
      p_application_id: values.id,
      p_is_approved: values.isYes,
      p_note: values.note,
    }),
  );
}

export async function endScholarship(input: unknown): Promise<AidResult> {
  const schema = z.object({ id, note: note.min(1, { error: "note_required" }) });
  return run("admin", schema, input, (client, values) =>
    client.rpc("end_scholarship", { p_application_id: values.id, p_note: values.note }),
  );
}

// Relief ---------------------------------------------------------------------------------------------

export async function requestRelief(input: unknown): Promise<AidResult> {
  return run("student", z.object({ billId: id, reason }), input, (client, values) =>
    client.rpc("request_relief", { p_bill_id: values.billId, p_reason: values.reason }),
  );
}

export async function withdrawRelief(input: unknown): Promise<AidResult> {
  return run("student", id, input, (client, value) => client.rpc("withdraw_relief", { p_request_id: value }));
}

export async function approveRelief(input: unknown): Promise<AidResult> {
  const schema = z.object({ id, amount: rupiah.refine((value) => value > 0, { error: "invalid_amount" }), note });
  return run("admin", schema, input, (client, values) =>
    client.rpc("review_relief", {
      p_request_id: values.id,
      p_is_approved: true,
      p_amount: values.amount,
      p_note: values.note,
    }),
  );
}

export async function rejectRelief(input: unknown): Promise<AidResult> {
  const schema = z.object({ id, note: note.min(1, { error: "note_required" }) });
  return run("admin", schema, input, (client, values) =>
    client.rpc("review_relief", { p_request_id: values.id, p_is_approved: false, p_amount: 0, p_note: values.note }),
  );
}
