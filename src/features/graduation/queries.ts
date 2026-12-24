import "server-only";

import { z } from "zod";

import { isReadyToGraduate, type GraduationFacts } from "@/lib/academic/graduation";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

const missing = z.array(z.object({ code: z.string(), name: z.record(z.string(), z.string()), sks: z.number() }));
type Row = {
  status: Tables<"students">["status"];
  passed_sks: number;
  gpa: number | null;
  missing: Json;
  thesis: GraduationFacts["thesis"];
};

export type Progress = {
  status: Row["status"];
  missing: { code: string; name: Json; sks: number }[];
  facts: GraduationFacts;
  isReady: boolean;
};

function toProgress(row: Row): Progress {
  const courses = missing.parse(row.missing);
  const facts = {
    passedSks: row.passed_sks,
    gpa: row.gpa === null ? null : Number(row.gpa),
    missing: courses.length,
    thesis: row.thesis,
  };
  return { status: row.status, missing: courses, facts, isReady: isReadyToGraduate(facts) };
}

/** Null when this person may not see the student. */
export async function getGraduation(studentId: string): Promise<Progress | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("graduation_progress", { p_student_id: studentId });
  if (error?.message === "not_allowed") return null;
  if (error) throw new Error(`Could not read graduation: ${error.code}`);
  return data[0] ? toProgress(data[0]) : null;
}

export type Candidate = Progress & { id: string; name: string; nim: string; program: Json };

const ORDER = (row: Candidate) => (row.status === "graduated" ? 2 : row.isReady ? 0 : 1);

/** For admins: who is ready comes first, and who has graduated last. */
export async function getCandidates(): Promise<Candidate[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("graduation_candidates");
  if (error) throw new Error(`Could not read graduation: ${error.code}`);
  return data
    .map((row) => ({
      ...toProgress(row),
      id: row.student_id,
      name: row.full_name,
      nim: row.nim,
      program: row.program,
    }))
    .toSorted((a, b) => ORDER(a) - ORDER(b) || b.facts.passedSks - a.facts.passedSks);
}
