"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { BANKS, PART_COUNTS } from "@/lib/academic/bills";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { rupiah } from "@/lib/rupiah";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/service";

import { toPaymentError, type CountResult, type PaymentResult } from "./errors";

const PAYERS: readonly Role[] = ["student", "parent"];
const fail = (value: unknown) => ({ ok: false as const, code: toPaymentError(value) });
const isAdmin = async () => (await getProfile())?.role === "admin";

const numberSchema = z.object({
  billId: z.uuid({ error: "not_allowed" }),
  bank: z.enum(BANKS, { error: "bank_required" }),
});

/** A dummy number for 24 hours. The database checks that this is an own bill, or a child's. */
export async function createNumber(input: unknown): Promise<PaymentResult> {
  const profile = await getProfile();
  if (!profile || !PAYERS.includes(profile.role)) return fail("not_allowed");
  const parsed = numberSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("create_virtual_account", {
    p_bill_id: parsed.data.billId,
    p_bank_code: parsed.data.bank,
  });
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

const partsSchema = z.object({
  billId: z.uuid({ error: "not_allowed" }),
  parts: z
    .string({ error: "invalid_parts" })
    .transform(Number)
    .refine((value) => PART_COUNTS.some((count) => count === value), { error: "invalid_parts" }),
});

/** Pay at once, or in 2 or 3 parts. Until the first part is paid this can change. */
export async function splitInParts(input: unknown): Promise<PaymentResult> {
  const profile = await getProfile();
  if (!profile || !PAYERS.includes(profile.role)) return fail("not_allowed");
  const parsed = partsSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("split_bill", { p_bill_id: parsed.data.billId, p_parts: parsed.data.parts });
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** No money moves. Only the server may call the function, and it checks who is paying. */
export async function simulatePayment(accountId: unknown): Promise<PaymentResult> {
  if (!env.isDemoMode()) return fail("demo_off");
  const profile = await getProfile();
  if (!profile || !PAYERS.includes(profile.role)) return fail("not_allowed");
  const id = z.uuid().safeParse(accountId);
  if (!id.success) return fail("unavailable");
  const { error } = await createServiceSupabase().rpc("simulate_payment", {
    p_virtual_account_id: id.data,
    p_profile_id: profile.id,
  });
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

/** For every active student who has none yet. Returns how many are new. */
export async function issueRegistrationBills(semesterId: unknown): Promise<CountResult> {
  if (!(await isAdmin())) return fail("not_allowed");
  const id = z.uuid().safeParse(semesterId);
  if (!id.success) return fail("unavailable");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("issue_registration_bills", { p_semester_id: id.data });
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true, count: data };
}

/** Everyone with a bill that is overdue or due within a week, at most once a day. */
export async function remindUnpaid(): Promise<CountResult> {
  if (!(await isAdmin())) return fail("not_allowed");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("remind_unpaid_bills");
  if (error) return fail(error.message);
  pushSoon();
  return { ok: true, count: data };
}

const discountSchema = z.object({
  billId: z.uuid({ error: "not_allowed" }),
  description: z.string().trim().max(200, { error: "description_required" }),
  // Nothing removes the discount.
  amount: rupiah,
});

export async function setDiscount(input: unknown): Promise<PaymentResult> {
  if (!(await isAdmin())) return fail("not_allowed");
  const parsed = discountSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("set_bill_discount", {
    p_bill_id: parsed.data.billId,
    p_description: parsed.data.description,
    p_amount: parsed.data.amount,
  });
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}
