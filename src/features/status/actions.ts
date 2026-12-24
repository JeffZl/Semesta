"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { SETTABLE_STATUSES } from "@/lib/academic/status";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toStatusError, type CountResult, type StatusResult } from "./errors";

const fail = (value: unknown) => ({ ok: false as const, code: toStatusError(value) });

const schema = z
  .object({
    studentId: z.uuid({ error: "not_allowed" }),
    status: z.enum(SETTABLE_STATUSES, { error: "not_allowed" }),
    reason: z.string().trim().max(300, { error: "reason_required" }),
  })
  .refine(({ status, reason }) => status === "active" || reason !== "", { error: "reason_required" });

/** For the active semester. The database checks the role and the KRS again. */
export async function setStatus(input: unknown): Promise<StatusResult> {
  if ((await getProfile())?.role !== "admin") return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { studentId, status, reason } = parsed.data;
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("set_student_status", {
    p_student_id: studentId,
    p_status: status,
    p_reason: reason,
  });
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Everyone without an approved KRS becomes Non-Aktif. */
export async function closeKrsPeriod(semesterId: unknown): Promise<CountResult> {
  if ((await getProfile())?.role !== "admin") return fail("not_allowed");
  const id = z.uuid().safeParse(semesterId);
  if (!id.success) return fail("unavailable");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("close_krs_period", { p_semester_id: id.data });
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true, count: data };
}
