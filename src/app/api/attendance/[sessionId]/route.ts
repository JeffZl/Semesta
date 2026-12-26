import { z } from "zod";

import { getMarks } from "@/features/attendance/queries";
import { getAssistedClasses } from "@/features/schedule/queries";
import type { LiveAnswer, Mark } from "@/features/attendance/types";
import { upcomingCodes } from "@/lib/attendance/qr-code";
import { getProfile } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

const answer = (body: LiveAnswer<Mark> | { code: string }, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** The current code and list, only for the lecturer of the class and its assistants. */
export async function GET(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const profile = await getProfile();
  if (!profile) return answer({ code: "not_allowed" }, 401);
  // Admins and students of the class can read a session too, but never see a code.
  if (profile.role !== "lecturer" && profile.role !== "student") return answer({ code: "not_allowed" }, 403);
  if (!z.uuid().safeParse(sessionId).success) return answer({ code: "not_found" }, 404);

  const supabase = await createServerSupabase();
  const [session, marks] = await Promise.all([
    // Row Level Security shows a lecturer only the sessions of their own classes. For a student see below.
    supabase
      .from("class_sessions")
      .select("class_id, ends_at, status, attendance_windows(closed_at)")
      .eq("id", sessionId)
      .maybeSingle(),
    getMarks(sessionId),
  ]);
  if (session.error) return answer({ code: "unavailable" }, 503);
  if (!session.data) return answer({ code: "not_found" }, 404);
  if (profile.role === "student" && !(await getAssistedClasses()).includes(session.data.class_id)) {
    return answer({ code: "not_allowed" }, 403);
  }

  const now = new Date();
  const { ends_at, status, attendance_windows: window } = session.data;
  const isOpen = window !== null && !window.closed_at && status === "scheduled" && now < new Date(ends_at);
  const codes = isOpen ? upcomingCodes("attendance", sessionId, now, env.attendanceQrSecret()) : [];
  return answer({ isOpen, marks, codes });
}
