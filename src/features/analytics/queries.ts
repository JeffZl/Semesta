import "server-only";

import { cache } from "react";
import { z } from "zod";

import { attentionReasons } from "@/lib/academic/analytics";
import { createServerSupabase } from "@/lib/supabase/server";

const score = z.number().nullable();
const totals = z.object({
  students: z.number(),
  attended: z.number(),
  expected: z.number(),
  onTime: z.number(),
  toHandIn: z.number(),
  averageScore: score,
  scoreCount: z.number(),
});
const spread = z.object({ count: z.number(), average: score, lowest: score, highest: score });
const facts = z.object({
  totals,
  students: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      nim: z.string(),
      absences: z.number(),
      attended: z.number(),
      expected: z.number(),
      missing: z.number(),
      averageScore: score,
      scoreCount: z.number(),
      finalScore: score,
      letter: z.string().nullable(),
    }),
  ),
  sessions: z.array(
    z.object({
      number: z.number(),
      type: z.enum(["lecture", "uts", "uas"]),
      present: z.number(),
      late: z.number(),
      excused: z.number(),
      absent: z.number(),
    }),
  ),
  assignments: z.array(spread.extend({ title: z.string() })),
  exams: z.object({ uts: spread, uas: spread }),
  materials: z.array(z.object({ title: z.string(), number: z.number(), opened: z.number() })),
  sections: z.array(z.object({ section: z.string(), totals })),
});

/** Null when this person may not see the class. The database checks that they teach it or are an admin. */
export const getAnalytics = cache(async (classId: string) => {
  if (!z.uuid().safeParse(classId).success) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("class_analytics", { p_class_id: classId });
  if (error?.message === "not_allowed") return null;
  if (error) throw new Error(`Could not read analytics: ${error.code}`);
  const found = facts.parse(data);
  return {
    ...found,
    students: found.students.map((student) => ({ ...student, reasons: attentionReasons(student) })),
  };
});
export type Analytics = NonNullable<Awaited<ReturnType<typeof getAnalytics>>>;
export type StudentRow = Analytics["students"][number];
