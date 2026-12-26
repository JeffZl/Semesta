import "server-only";

import { createPostName } from "@/features/assistants/parts";
import { getFinishedPositions } from "@/features/assistants/queries";
import { ASSISTANT_POINTS } from "@/lib/academic/assistants";
import { jakartaDate } from "@/lib/academic/dates";
import { ORIENTATION_POINTS } from "@/lib/academic/first-year";
import { EVENT_POINTS, type ActivityKind } from "@/lib/academic/graduation";
import { createServerSupabase } from "@/lib/supabase/server";

import { getClaims } from "./queries";

type Activity = {
  id: string;
  title: string;
  on: string;
  kind: ActivityKind | "event" | "orientation" | "assistant";
  points: number;
};
export type Portfolio = {
  thesis: string | null;
  practices: string[];
  /** The oldest first. */
  activities: Activity[];
  points: number;
};

/** What the SKPI lists. Row Level Security gives it only to the student and admins. */
export async function getPortfolio(studentId: string): Promise<Portfolio> {
  const supabase = await createServerSupabase();
  const [student, theses, practices, orientation, claims, positions, postName] = await Promise.all([
    supabase.from("students").select("profile_id").eq("id", studentId).maybeSingle(),
    supabase.from("theses").select("title").eq("student_id", studentId).eq("status", "finished").limit(1),
    supabase.from("internships").select("place, location").eq("student_id", studentId).eq("status", "finished"),
    supabase
      .from("orientation_certificates")
      .select("id, created_at, students(entry_year)")
      .eq("student_id", studentId),
    getClaims(studentId),
    getFinishedPositions(studentId),
    createPostName(),
  ]);
  const error = student.error ?? theses.error ?? practices.error ?? orientation.error;
  if (error || !student.data) throw new Error(`Could not read the portfolio: ${error?.code ?? "empty"}`);
  const events = await supabase
    .from("event_registrations")
    .select("id, events(title, starts_at)")
    .eq("profile_id", student.data.profile_id)
    .not("checked_in_at", "is", null);
  if (events.error) throw new Error(`Could not read the events: ${events.error.code}`);

  const activities: Activity[] = [
    ...events.data.map(({ id, events: event }) => ({
      id,
      title: event.title,
      on: jakartaDate(new Date(event.starts_at)),
      kind: "event" as const,
      points: EVENT_POINTS,
    })),
    ...(orientation.data ?? []).map(({ id, created_at, students }) => ({
      id,
      title: `PKKMB ${students.entry_year}`,
      on: jakartaDate(new Date(created_at)),
      kind: "orientation" as const,
      points: ORIENTATION_POINTS,
    })),
    ...positions.map(({ id, post, endedOn }) => ({
      id,
      title: postName(post),
      on: endedOn,
      kind: "assistant" as const,
      points: ASSISTANT_POINTS,
    })),
    ...claims
      .filter(({ status }) => status === "approved")
      .map(({ id, title, heldOn, kind, points }) => ({ id, title, on: heldOn, kind, points })),
  ].toSorted((a, b) => a.on.localeCompare(b.on));
  return {
    thesis: theses.data?.[0]?.title ?? null,
    practices: (practices.data ?? []).map(({ place, location }) => `${place}, ${location}`),
    activities,
    points: activities.reduce((sum, { points }) => sum + points, 0),
  };
}
