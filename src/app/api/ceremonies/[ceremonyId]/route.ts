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

/** The current check-in code of a wisuda and who is here, only for admins. */
export async function GET(_request: Request, { params }: { params: Promise<{ ceremonyId: string }> }) {
  const { ceremonyId } = await params;
  const profile = await getProfile();
  if (!profile) return answer({ code: "not_allowed" }, 401);
  // Everyone can read when a wisuda is, so the role decides who may see a code.
  if (profile.role !== "admin") return answer({ code: "not_allowed" }, 403);
  if (!z.uuid().safeParse(ceremonyId).success) return answer({ code: "not_found" }, 404);

  const supabase = await createServerSupabase();
  const [ceremony, arrivals] = await Promise.all([
    supabase.from("ceremonies").select("starts_at, ends_at").eq("id", ceremonyId).maybeSingle(),
    supabase
      .from("ceremony_registrations")
      .select("id, checked_in_at")
      .eq("ceremony_id", ceremonyId)
      .not("checked_in_at", "is", null),
  ]);
  if (ceremony.error || arrivals.error) return answer({ code: "unavailable" }, 503);
  if (!ceremony.data) return answer({ code: "not_found" }, 404);

  const now = new Date();
  const isOpen = isCheckInOpen({ startsAt: ceremony.data.starts_at, endsAt: ceremony.data.ends_at }, now);
  return answer({
    isOpen,
    marks: arrivals.data.map((row) => ({ id: row.id, checkedInAt: row.checked_in_at! })),
    codes: isOpen ? upcomingCodes("ceremony", ceremonyId, now, env.attendanceQrSecret()) : [],
  });
}
