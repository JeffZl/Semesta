import { z } from "zod";

import { getMarks } from "@/features/attendance/queries";
import type { LiveAnswer } from "@/features/attendance/types";
import { createAttendanceCode, WINDOW_SECONDS } from "@/lib/attendance/qr-code";
import { getProfile } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

const answer = (body: LiveAnswer | { code: string }, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** The current code and list, only for the lecturer of the class. */
export async function GET(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const profile = await getProfile();
  if (!profile) return answer({ code: "not_allowed" }, 401);
  // Admins and students can read a session too, so the role alone decides who may see a code.
  if (profile.role !== "lecturer") return answer({ code: "not_allowed" }, 403);
  if (!z.uuid().safeParse(sessionId).success) return answer({ code: "not_found" }, 404);

  const supabase = await createServerSupabase();
  const [session, marks] = await Promise.all([
    // Row Level Security shows a lecturer only the sessions of their own classes.
    supabase
      .from("class_sessions")
      .select("ends_at, status, attendance_windows(closed_at)")
      .eq("id", sessionId)
      .maybeSingle(),
    getMarks(sessionId),
  ]);
  if (session.error) return answer({ code: "unavailable" }, 503);
  if (!session.data) return answer({ code: "not_found" }, 404);

  const now = new Date();
  const { ends_at, status, attendance_windows: window } = session.data;
  const isOpen = window !== null && !window.closed_at && status === "scheduled" && now < new Date(ends_at);
  const secret = env.attendanceQrSecret();
  const codes = isOpen
    ? [0, WINDOW_SECONDS].map((later) => {
        const { code, endsAt } = createAttendanceCode(sessionId, new Date(now.getTime() + later * 1000), secret);
        const endsIn = endsAt - now.getTime();
        return { code, startsIn: endsIn - WINDOW_SECONDS * 1000, endsIn };
      })
    : [];
  return answer({ isOpen, marks, codes });
}
