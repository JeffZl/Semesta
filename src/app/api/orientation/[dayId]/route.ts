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

/** The current check-in code of a day of the PKKMB and who is here, only for admins. */
export async function GET(_request: Request, { params }: { params: Promise<{ dayId: string }> }) {
  const { dayId } = await params;
  const profile = await getProfile();
  if (!profile) return answer({ code: "not_allowed" }, 401);
  // First-year students can read when a day is, so the role decides who may see a code.
  if (profile.role !== "admin") return answer({ code: "not_allowed" }, 403);
  if (!z.uuid().safeParse(dayId).success) return answer({ code: "not_found" }, 404);

  const supabase = await createServerSupabase();
  const [day, arrivals] = await Promise.all([
    supabase.from("orientation_days").select("starts_at, ends_at").eq("id", dayId).maybeSingle(),
    supabase.from("orientation_attendance").select("student_id, checked_in_at").eq("day_id", dayId),
  ]);
  if (day.error || arrivals.error) return answer({ code: "unavailable" }, 503);
  if (!day.data) return answer({ code: "not_found" }, 404);

  const now = new Date();
  const isOpen = isCheckInOpen({ startsAt: day.data.starts_at, endsAt: day.data.ends_at }, now);
  return answer({
    isOpen,
    marks: arrivals.data.map((row) => ({ id: row.student_id, checkedInAt: row.checked_in_at })),
    codes: isOpen ? upcomingCodes("orientation", dayId, now, env.attendanceQrSecret()) : [],
  });
}
