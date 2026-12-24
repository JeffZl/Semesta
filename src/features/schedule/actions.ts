"use server";

import { revalidatePath } from "next/cache";

import { pushSoon } from "@/features/push/deliver";
import { atJakarta } from "@/lib/academic/dates";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { cancelSchema, rescheduleSchema, toChangeError, type ChangeError } from "./change-schemas";

type Result = { ok: true } | { ok: false; code: ChangeError };

const mayChangeSessions = async () => ["lecturer", "admin"].includes((await getProfile())?.role ?? "");

/** The database checks that the class belongs to the lecturer, and that the room and lecturer are free. */
export async function rescheduleSession(input: unknown): Promise<Result> {
  if (!(await mayChangeSessions())) return { ok: false, code: "not_allowed" };
  const parsed = rescheduleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: toChangeError(parsed.error.issues[0]?.message) };

  const { sessionId, date, startTime, endTime, mode, room, meetingUrl, reason } = parsed.data;
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("reschedule_session", {
    p_session_id: sessionId,
    p_starts_at: atJakarta(date, startTime).toISOString(),
    p_ends_at: atJakarta(date, endTime).toISOString(),
    p_mode: mode,
    p_room: mode === "onsite" ? room : "",
    p_meeting_url: mode === "online" ? meetingUrl : "",
    p_reason: reason,
  });
  if (error) return { ok: false, code: toChangeError(error.message) };
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function cancelSession(input: unknown): Promise<Result> {
  if (!(await mayChangeSessions())) return { ok: false, code: "not_allowed" };
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: toChangeError(parsed.error.issues[0]?.message) };

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("cancel_session", {
    p_session_id: parsed.data.sessionId,
    p_reason: parsed.data.reason,
  });
  if (error) return { ok: false, code: toChangeError(error.message) };
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}
