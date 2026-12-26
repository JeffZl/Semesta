import "server-only";

import { submissionState, type SubmissionState } from "@/lib/academic/assignments";
import { jakartaDate } from "@/lib/academic/dates";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

import { notAssisted } from "./queries";
import type { ScheduleRole } from "./types";

export type Deadline = {
  id: string;
  classId: string;
  title: string;
  course: Json;
  dueAt: string;
  /** Only for students: how their own work stands. */
  state: SubmissionState | null;
};

/** Assignments that are due in this time. Row Level Security limits this to the classes someone takes or teaches. */
export async function getDeadlines(role: ScheduleRole, from: Date, to: Date, now: Date): Promise<Deadline[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("assignments")
    .select(
      `id, class_id, title, due_at, allow_late, scores_published_at, classes!inner(courses!inner(name)),
       submissions(submitted_at, submission_reviews(score))`,
    )
    .gte("due_at", from.toISOString())
    .lt("due_at", to.toISOString())
    .not("class_id", "in", await notAssisted())
    .order("due_at");
  if (error) throw new Error(`Could not read deadlines: ${error.code}`);
  const isToday = (moment: string) => jakartaDate(new Date(moment)) === jakartaDate(now);
  return data.map((row) => {
    const own = row.submissions[0];
    const timing = {
      dueAt: row.due_at,
      allowLate: row.allow_late,
      submittedAt: own?.submitted_at ?? null,
      scoresPublishedAt: row.scores_published_at,
      hasScore: Boolean(own?.submission_reviews),
    };
    return {
      id: row.id,
      classId: row.class_id,
      title: row.title,
      course: row.classes.courses.name,
      dueAt: row.due_at,
      state: role === "student" ? submissionState(timing, now, isToday) : null,
    };
  });
}
