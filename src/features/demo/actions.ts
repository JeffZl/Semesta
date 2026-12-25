"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { done, fail } from "@/features/learning/action-helpers";
import type { LearningResult } from "@/features/learning/schemas";
import { getProfile } from "@/lib/auth/session";
import { PERIODS } from "@/lib/demo/periods";
import { createServerSupabase } from "@/lib/supabase/server";

import type { DemoError } from "./errors";
import { getDemoState, replaceDemoData, startLiveClass, type LiveClass } from "./service";

type Failure = { ok: false; code: DemoError };
const NOT_ALLOWED: Failure = { ok: false, code: "not_allowed" };

const isOwner = async () => (await getProfile())?.is_owner === true;

/** Owner only. The shared demo accounts can never replace the data. */
export async function generateDemo(input: unknown): Promise<{ ok: true } | Failure> {
  if (!(await isOwner())) return NOT_ALLOWED;
  const period = z.enum(PERIODS).safeParse(input);
  if (!period.success) return { ok: false, code: "unavailable" };

  const result = await replaceDemoData(period.data);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/** Owner only. A fresh set for the period chosen last. */
export async function resetDemo(): Promise<{ ok: true } | Failure> {
  if (!(await isOwner())) return NOT_ALLOWED;
  const { period } = await getDemoState();
  const result = await replaceDemoData(period);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/** Owner only. Stops or allows all posts and messages. The database checks the owner again. */
export async function setPostingStopped(isStopped: boolean): Promise<LearningResult> {
  if (!(await isOwner())) return fail("not_allowed");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("set_posting_stopped", { p_is_stopped: isStopped === true });
  return error ? fail(error.message) : done();
}

/** For the owner and the shared demo accounts. */
export async function startLiveDemoClass(): Promise<{ ok: true; live: LiveClass } | Failure> {
  const profile = await getProfile();
  if (!profile || !(profile.is_owner || profile.is_demo_account)) return NOT_ALLOWED;
  const result = await startLiveClass();
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
