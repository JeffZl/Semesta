import "server-only";

import { cache } from "react";

import { rows } from "@/features/admin/queries";
import type { Scholarship } from "@/lib/academic/aid";
import type { BillKind } from "@/lib/academic/bills";
import type { Term } from "@/lib/academic/semester";
import { createServerSupabase } from "@/lib/supabase/server";

export type AidStatus = "submitted" | "approved" | "rejected" | "ended";
export type Program = Scholarship & { id: string; title: string; description: string };

/** Every scholarship with the places that are taken. What closes first comes first. */
export const getPrograms = cache(async (): Promise<Program[]> => {
  const supabase = await createServerSupabase();
  const [programs, places] = await Promise.all([
    supabase.from("scholarships").select("*").order("closes_at").order("id"),
    supabase.rpc("scholarship_places"),
  ]);
  const taken = new Map(rows(places).map((row) => [row.scholarship_id, row.taken]));
  return rows(programs).map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    percent: row.percent,
    quota: row.quota,
    taken: taken.get(row.id) ?? 0,
    minimumGpa: row.minimum_gpa,
    closesAt: row.closes_at,
  }));
});

/** The student's own applications, the newest first. Nobody else gets any here. */
export const getOwnApplications = cache(async (studentId: string) => {
  const supabase = await createServerSupabase();
  const found = rows(
    await supabase
      .from("scholarship_applications")
      .select("id, scholarship_id, status, reason, note, created_at, decided_at, scholarships(title, percent)")
      .eq("student_id", studentId)
      .order("created_at", { ascending: false }),
  );
  return found.map((row) => ({
    id: row.id,
    programId: row.scholarship_id,
    title: row.scholarships.title,
    percent: row.scholarships.percent,
    status: row.status as AidStatus,
    reason: row.reason,
    note: row.note,
    sentAt: row.created_at,
    decidedAt: row.decided_at,
  }));
});
export type OwnApplication = Awaited<ReturnType<typeof getOwnApplications>>[number];

/** Only active students can apply. */
export async function isActiveStudent(studentId: string): Promise<boolean> {
  const supabase = await createServerSupabase();
  return rows(await supabase.from("students").select("status").eq("id", studentId))[0]?.status === "active";
}

/** For admins: every application, the oldest first. The IPK is there while a decision is waiting. */
export async function getApplications() {
  const supabase = await createServerSupabase();
  return rows(await supabase.rpc("scholarship_requests")).map((row) => ({
    id: row.application_id,
    programId: row.scholarship_id,
    studentId: row.student_id,
    name: row.full_name,
    nim: row.nim,
    reason: row.reason,
    status: row.status as AidStatus,
    note: row.note as string | null,
    sentAt: row.sent_at,
    decidedAt: row.decided_at as string | null,
    gpa: row.gpa as number | null,
  }));
}
export type Application = Awaited<ReturnType<typeof getApplications>>[number];

const RELIEF_COLUMNS = `
  id, bill_id, reason, status, amount, note, created_at, decided_at,
  students!inner(nim, profiles!inner(full_name)),
  bills!inner(kind, semesters!inner(term, academic_year), bill_items(kind, amount))
` as const;

type ReliefRow = {
  id: string;
  bill_id: string;
  reason: string;
  status: string;
  amount: number | null;
  note: string | null;
  created_at: string;
  decided_at: string | null;
  students: { nim: string; profiles: { full_name: string } };
  bills: {
    kind: BillKind;
    semesters: { term: Term; academic_year: string };
    bill_items: { kind: string; amount: number }[];
  };
};
const toRelief = (row: ReliefRow) => ({
  id: row.id,
  billId: row.bill_id,
  name: row.students.profiles.full_name,
  nim: row.students.nim,
  reason: row.reason,
  status: row.status as Exclude<AidStatus, "ended">,
  amount: row.amount,
  note: row.note,
  sentAt: row.created_at,
  decidedAt: row.decided_at,
  kind: row.bills.kind,
  term: row.bills.semesters.term,
  year: row.bills.semesters.academic_year,
  /** Before any discount. */
  cost: row.bills.bill_items.filter(({ kind }) => kind !== "discount").reduce((sum, { amount }) => sum + amount, 0),
});
export type Relief = ReturnType<typeof toRelief>;

/** The requests for one bill, the newest first. Row Level Security keeps them from parents. */
export async function getReliefOf(billId: string): Promise<Relief[]> {
  const supabase = await createServerSupabase();
  return rows(
    await supabase
      .from("relief_requests")
      .select(RELIEF_COLUMNS)
      .eq("bill_id", billId)
      .order("created_at", { ascending: false }),
  ).map(toRelief);
}

/** For admins: every request, the oldest first. */
export async function getAllRelief(): Promise<Relief[]> {
  const supabase = await createServerSupabase();
  return rows(await supabase.from("relief_requests").select(RELIEF_COLUMNS).order("created_at").order("id")).map(
    toRelief,
  );
}

/** For the admin's home page: what waits for a decision. */
export async function countWaitingAid() {
  const supabase = await createServerSupabase();
  const count = async (table: "scholarship_applications" | "relief_requests") => {
    const { count: total, error } = await supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("status", "submitted");
    if (error) throw new Error(`Could not count what waits: ${error.message}`);
    return total ?? 0;
  };
  const [scholarships, relief] = await Promise.all([count("scholarship_applications"), count("relief_requests")]);
  return { scholarships, relief };
}
