"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getProfile } from "@/lib/auth/session";
import { PERIODS } from "@/lib/demo/periods";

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

/** For the owner and the shared demo accounts. */
export async function startLiveDemoClass(): Promise<{ ok: true; live: LiveClass } | Failure> {
  const profile = await getProfile();
  if (!profile || !(profile.is_owner || profile.is_demo_account)) return NOT_ALLOWED;
  const result = await startLiveClass();
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
