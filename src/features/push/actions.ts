"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";

import { getProfile } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { isPushService } from "@/lib/push/endpoints";
import { createServiceSupabase } from "@/lib/supabase/service";

import { sendTest } from "./deliver";
import { forgetDevice, getDevice, rememberDevice } from "./device";
import type { PushResult } from "./errors";

/** What a browser gives after someone allowed notifications. */
const subscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushService),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export async function enablePush(input: unknown): Promise<PushResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, code: "not_allowed" };
  if (!env.vapid()) return { ok: false, code: "push_off" };
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "push_unsupported" };

  const { data, error } = await createServiceSupabase().rpc("save_push_subscription", {
    p_profile_id: profile.id,
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.keys.p256dh,
    p_auth: parsed.data.keys.auth,
    p_locale: await getLocale(),
  });
  if (error || !data) return { ok: false, code: "unavailable" };
  await rememberDevice(data);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function disablePush(): Promise<PushResult> {
  if (!(await getProfile())) return { ok: false, code: "not_allowed" };
  await forgetDevice();
  revalidatePath("/", "layout");
  return { ok: true };
}

/** One message to this browser only, so a visitor can see that it works. */
export async function testPush(): Promise<PushResult> {
  const profile = await getProfile();
  const device = profile && (await getDevice(profile.id));
  if (!device) return { ok: false, code: "not_allowed" };
  return (await sendTest(device)) ? { ok: true } : { ok: false, code: "push_failed" };
}
