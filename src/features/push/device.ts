import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

import type { Locale } from "@/i18n/locales";
import { createServiceSupabase } from "@/lib/supabase/service";

/** Which subscription belongs to this browser. Hidden from page scripts, like the session. */
const DEVICE_COOKIE = "semesta-device";
const ONE_YEAR = 60 * 60 * 24 * 365;

const deviceId = async (): Promise<string | null> =>
  z.uuid().safeParse((await cookies()).get(DEVICE_COOKIE)?.value).data ?? null;

export async function rememberDevice(id: string): Promise<void> {
  (await cookies()).set(DEVICE_COOKIE, id, {
    path: "/",
    maxAge: ONE_YEAR,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}

export type Device = { id: string; endpoint: string; p256dh: string; auth: string; locale: string };

/** The subscription of this browser, if it belongs to this person. */
export async function getDevice(profileId: string): Promise<Device | null> {
  const id = await deviceId();
  if (!id) return null;
  const { data, error } = await createServiceSupabase()
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth, locale")
    .eq("id", id)
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) console.error("Could not read a push subscription:", error.message);
  return data;
}

/** At every login and logout, so the next person here never gets messages meant for the last one. */
export async function forgetDevice(): Promise<void> {
  const id = await deviceId();
  if (!id) return;
  const { error } = await createServiceSupabase().from("push_subscriptions").delete().eq("id", id);
  // Without the cookie nothing could remove the row later, so it stays when this failed.
  if (error) return console.error("Could not remove a push subscription:", error.message);
  (await cookies()).delete(DEVICE_COOKIE);
}

/** Messages follow the language of the browser they arrive on. */
export async function setDeviceLocale(locale: Locale): Promise<void> {
  const id = await deviceId();
  if (!id) return;
  const { error } = await createServiceSupabase().from("push_subscriptions").update({ locale }).eq("id", id);
  if (error) console.error("Could not change the language of push messages:", error.message);
}
