import { z } from "zod";

import type { LiveAnswer } from "@/features/attendance/types";
import type { Arrival } from "@/features/events/types";
import { upcomingCodes } from "@/lib/attendance/qr-code";
import { isCheckInOpen } from "@/lib/academic/events";
import { getProfile } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

const answer = (body: LiveAnswer<Arrival> | { code: string }, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** The current check-in code of an event and who is here, only for admins. */
export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const profile = await getProfile();
  if (!profile) return answer({ code: "not_allowed" }, 401);
  // Everyone can read an event, so the role decides who may see a code.
  if (profile.role !== "admin") return answer({ code: "not_allowed" }, 403);
  if (!z.uuid().safeParse(eventId).success) return answer({ code: "not_found" }, 404);

  const supabase = await createServerSupabase();
  const [event, arrivals] = await Promise.all([
    supabase.from("events").select("starts_at, ends_at").eq("id", eventId).maybeSingle(),
    supabase
      .from("event_registrations")
      .select("id, checked_in_at")
      .eq("event_id", eventId)
      .not("checked_in_at", "is", null),
  ]);
  if (event.error || arrivals.error) return answer({ code: "unavailable" }, 503);
  if (!event.data) return answer({ code: "not_found" }, 404);

  const now = new Date();
  const isOpen = isCheckInOpen({ startsAt: event.data.starts_at, endsAt: event.data.ends_at }, now);
  return answer({
    isOpen,
    marks: arrivals.data.map((row) => ({ id: row.id, checkedInAt: row.checked_in_at! })),
    codes: isOpen ? upcomingCodes("event", eventId, now, env.attendanceQrSecret()) : [],
  });
}
