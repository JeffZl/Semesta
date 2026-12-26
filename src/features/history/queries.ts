import "server-only";

import { z } from "zod";

import { rows } from "@/features/admin/queries";
import { createServerSupabase } from "@/lib/supabase/server";

export const HISTORY_KINDS = ["all", "attendance", "grades"] as const;
export type HistoryKind = (typeof HISTORY_KINDS)[number];
/** The database gives this many at a time. */
const PAGE_SIZE = 20;

const attendance = z.object({ status: z.enum(["present", "late", "excused", "absent"]) });
const parts = z.object({
  assignment: z.number().nullable(),
  uts: z.number().nullable(),
  uas: z.number().nullable(),
});
export type GradeParts = z.infer<typeof parts>;

/** What was changed, read from the saved values. A shape from an older version is shown without details. */
export type ChangeDetail =
  | {
      kind: "attendance";
      before: z.infer<typeof attendance>["status"] | null;
      after: z.infer<typeof attendance>["status"];
    }
  | { kind: "grade"; before: GradeParts; after: GradeParts }
  | { kind: "letter"; letter: string }
  | { kind: "none" };

function readDetail(action: string, before: unknown, after: unknown): ChangeDetail {
  if (action === "attendance_corrected") {
    const now = attendance.safeParse(after);
    if (now.success) {
      return { kind: "attendance", before: attendance.safeParse(before).data?.status ?? null, after: now.data.status };
    }
  }
  if (action === "grade_changed") {
    const [old, now] = [parts.safeParse(before), parts.safeParse(after)];
    if (old.success && now.success) return { kind: "grade", before: old.data, after: now.data };
  }
  if (action === "thesis_graded" || action === "internship_graded") {
    const letter = z.object({ letter: z.string() }).safeParse(after);
    if (letter.success) return { kind: "letter", letter: letter.data.letter };
  }
  return { kind: "none" };
}

export const CHANGE_ACTIONS = [
  "attendance_corrected",
  "grade_changed",
  "grades_published",
  "grades_reopened",
  "thesis_graded",
  "internship_graded",
  "mbkm_graded",
] as const;

/** One page of the history. A page past the end goes back to the first. */
export async function getChanges(kind: HistoryKind, query: string, wanted: number) {
  const supabase = await createServerSupabase();
  const read = async (page: number) =>
    rows(await supabase.rpc("change_history", { p_kind: kind, p_query: query, p_page: page }));
  let page = Math.min(Math.max(1, Math.trunc(wanted) || 1), 100_000);
  let found = await read(page);
  if (found.length === 0 && page > 1) {
    page = 1;
    found = await read(page);
  }
  const total = found[0]?.total ?? 0;
  return {
    page,
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    changes: found.flatMap((row) => {
      const action = CHANGE_ACTIONS.find((value) => value === row.action);
      if (!action) return [];
      return [
        {
          id: row.id,
          at: row.happened_at,
          action,
          detail: readDetail(action, row.before, row.after),
          actor: row.actor_name,
          // The generated types do not know that these can be empty.
          reason: row.reason as string | null,
          student: row.student_name as string | null,
          course: row.course,
          section: row.section as string | null,
          session: row.session_number as number | null,
        },
      ];
    }),
  };
}
export type Change = Awaited<ReturnType<typeof getChanges>>["changes"][number];
