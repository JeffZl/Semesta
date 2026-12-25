import "server-only";

import { getActiveSemester, lecturerNames } from "@/features/schedule/queries";
import { journalProgress } from "@/lib/academic/journal";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

export type Journal = { taught: string; note: string | null; updatedAt: string };

/** Row Level Security gives a journal only to the lecturer of the class and admins. */
export async function getJournal(sessionId: string): Promise<{ journal: Journal | null; isFinal: boolean }> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("class_sessions")
    .select("classes!inner(grades_published_at), session_journals(taught, note, updated_at)")
    .eq("id", sessionId)
    .single();
  if (error) throw new Error(`Could not read the class journal: ${error.code}`);
  const row = data.session_journals;
  return {
    journal: row && { taught: row.taught, note: row.note, updatedAt: row.updated_at },
    isFinal: data.classes.grades_published_at !== null,
  };
}

/** The sessions of a class that have a journal. */
export async function getJournaledSessions(classId: string): Promise<Set<string>> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("session_journals")
    .select("session_id, class_sessions!inner(class_id)")
    .eq("class_sessions.class_id", classId);
  if (error) throw new Error(`Could not read the class journals: ${error.code}`);
  return new Set(data.map((row) => row.session_id));
}

export type JournalRow = {
  classId: string;
  course: Json;
  section: string;
  lecturerName: string;
  /** Lectures that are over. */
  due: number;
  /** The numbers of those without a journal. */
  missing: number[];
};

/** Every class of the active semester, with the most missing journals first. Null without a semester. */
export async function getJournalOverview(now: Date): Promise<JournalRow[] | null> {
  const semester = await getActiveSemester();
  if (!semester) return null;
  const supabase = await createServerSupabase();
  // About 26 classes with 14 lectures each, below the limit of 1000 rows for one answer.
  const { data, error } = await supabase
    .from("classes")
    .select(
      `id, section, lecturer_id, courses!inner(code, name, kind),
       class_sessions(number, type, starts_at, ends_at, status, session_journals(id))`,
    )
    .eq("semester_id", semester.id)
    .eq("courses.kind", "regular");
  if (error) throw new Error(`Could not read the class journals: ${error.code}`);
  const names = await lecturerNames([...new Set(data.map((row) => row.lecturer_id))]);
  return data
    .toSorted((a, b) => `${a.courses.code} ${a.section}`.localeCompare(`${b.courses.code} ${b.section}`))
    .map((row) => ({
      classId: row.id,
      course: row.courses.name,
      section: row.section,
      lecturerName: names.get(row.lecturer_id) ?? "",
      ...journalProgress(
        row.class_sessions.map((session) => ({
          number: session.number,
          type: session.type,
          startsAt: session.starts_at,
          endsAt: session.ends_at,
          isCancelled: session.status === "cancelled",
          hasJournal: session.session_journals !== null,
        })),
        now,
      ),
    }))
    .toSorted((a, b) => b.missing.length - a.missing.length);
}
