import "server-only";

import { cache } from "react";
import { z } from "zod";

import { getActiveSemester } from "@/features/schedule/queries";
import type { FirstYearFacts } from "@/lib/academic/first-year";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/service";

import { NOTE_KINDS, type NoteKind } from "./schemas";

type Answer<T> = { data: T | null; error: { code: string } | null };
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read the first year: ${error?.code ?? "empty"}`);
  return data;
}

export type FirstYear = FirstYearFacts & {
  id: string;
  name: string;
  nim: string;
  program: Json;
  /** The number of the gugus. */
  group: number | null;
  /** The code of the certificate, for those who came every day. */
  code: string | null;
};

/** Every first-year student for admins, only the own row for a student, and nothing for everyone else. */
export const getFirstYears = cache(async (): Promise<FirstYear[]> => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("first_steps")).map((row) => ({
    id: row.student_id,
    name: row.full_name,
    nim: row.nim,
    program: row.program,
    // The generated types do not know that these three can be empty.
    group: row.group_number as number | null,
    code: row.code as string | null,
    krs: row.krs_status as FirstYearFacts["krs"],
    hasPaid: row.has_paid,
    hasMetAdvisor: row.has_met_advisor,
    hasCard: row.has_card,
    days: row.days,
    attended: row.attended,
  }));
});

/** Whether this signed-in student sees the page at all. */
export const isFirstYear = cache(async (): Promise<boolean> => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("can_see_orientation"));
});

export type OrientationDay = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
  bring: string;
  wear: string;
};

/** The entry year of the people who are new now. */
const newestYear = async () => Number((await getActiveSemester())?.academic_year.slice(0, 4) ?? 0);

/** The days of the PKKMB of this year, the first one first. */
export const getDays = cache(async (): Promise<OrientationDay[]> => {
  const supabase = await createServerSupabase();
  return read(
    await supabase
      .from("orientation_days")
      .select("id, title, starts_at, ends_at, location, bring, wear")
      .eq("entry_year", await newestYear())
      .order("starts_at"),
  ).map(({ starts_at: startsAt, ends_at: endsAt, ...row }) => ({ ...row, startsAt, endsAt }));
});

/** When a student checked in, by day. */
export async function getCheckIns(studentId: string): Promise<Map<string, string>> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("orientation_attendance")
    .select("day_id, checked_in_at")
    .eq("student_id", studentId);
  return new Map(read({ data, error }).map((row) => [row.day_id, row.checked_in_at]));
}

export type Newcomer = { id: string; name: string; nim: string; group: number | null; checkedInAt: string | null };

/** For admins: everyone who should come on this day. */
export async function getPeopleOfDay(dayId: string): Promise<Newcomer[]> {
  const supabase = await createServerSupabase();
  const [people, arrivals] = await Promise.all([
    getFirstYears(),
    supabase.from("orientation_attendance").select("student_id, checked_in_at").eq("day_id", dayId),
  ]);
  const arrived = new Map(read(arrivals).map((row) => [row.student_id, row.checked_in_at]));
  return people.map(({ id, name, nim, group }) => ({ id, name, nim, group, checkedInAt: arrived.get(id) ?? null }));
}

/** For admins: how many came on each day. */
export async function countArrivals(): Promise<Map<string, number>> {
  const supabase = await createServerSupabase();
  const counts = new Map<string, number>();
  const days = (await getDays()).map(({ id }) => id);
  for (const { day_id } of read(await supabase.from("orientation_attendance").select("day_id").in("day_id", days)))
    counts.set(day_id, (counts.get(day_id) ?? 0) + 1);
  return counts;
}

type Classmate = { name: string; program: Json };
export type OwnGroup = { number: number; mentor: Classmate | null; members: Classmate[] };
const classmates = z.array(z.object({ name: z.string(), program: z.record(z.string(), z.string()) }));

/** The gugus of the signed-in first-year student. */
export async function getOwnGroup(): Promise<OwnGroup | null> {
  const supabase = await createServerSupabase();
  const row = read(await supabase.rpc("my_orientation_group"))[0];
  if (!row) return null;
  const mentor = row.mentor_name as string | null;
  return {
    number: row.number,
    mentor: mentor ? { name: mentor, program: row.mentor_program } : null,
    members: classmates.parse(row.members),
  };
}

export type Group = { id: string; number: number; mentor: { id: string; name: string } | null; memberIds: string[] };

/** For admins: the groups of this year. */
export async function getGroups(): Promise<Group[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase
      .from("orientation_groups")
      .select("id, number, students(id, profiles(full_name)), orientation_members(student_id)")
      .eq("entry_year", await newestYear())
      .order("number"),
  ).map((row) => ({
    id: row.id,
    number: row.number,
    mentor: row.students && { id: row.students.id, name: row.students.profiles.full_name },
    memberIds: row.orientation_members.map(({ student_id }) => student_id),
  }));
}

export type MentorOption = { id: string; name: string; nim: string };

/** For admins: older students who can be a kakak pendamping. */
export async function getMentorOptions(): Promise<MentorOption[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase
      .from("students")
      .select("id, nim, profiles!inner(full_name)")
      .eq("status", "active")
      .lt("entry_year", await newestYear()),
  )
    .map((row) => ({ id: row.id, name: row.profiles.full_name, nim: row.nim }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

export type CampusNote = { id: string; kind: NoteKind; title: string; body: string };

/** Where to go for what, and common questions. */
export async function getNotes(): Promise<CampusNote[]> {
  const supabase = await createServerSupabase();
  return read(await supabase.from("campus_notes").select("id, kind, title, body").order("position")).map((row) => ({
    ...row,
    kind: NOTE_KINDS.find((kind) => kind === row.kind)!,
  }));
}

export type OrientationCertificate = { name: string; program: Json; degree: string; year: number; issuedAt: string };

/** For the public page, which has no login. The code itself is the permission. */
export async function verifyOrientation(code: string): Promise<OrientationCertificate | null> {
  const row = read(await createServiceSupabase().rpc("verify_orientation", { p_code: code }))[0];
  return row
    ? {
        name: row.full_name,
        program: row.program,
        degree: row.degree,
        year: row.entry_year,
        issuedAt: row.issued_at,
      }
    : null;
}

/** The own certificate, or that of any student for an admin. Row Level Security decides who may read it. */
export async function getOrientationCertificate(
  studentId: string,
): Promise<(OrientationCertificate & { code: string }) | null> {
  if (!z.uuid().safeParse(studentId).success) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("orientation_certificates")
    .select("code")
    .eq("student_id", studentId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the certificate: ${error.code}`);
  const found = data && (await verifyOrientation(data.code));
  return found && { ...found, code: data.code };
}
