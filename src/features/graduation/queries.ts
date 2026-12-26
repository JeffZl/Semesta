import "server-only";

import { cache } from "react";
import { z } from "zod";

import {
  ACTIVITY_KINDS,
  EVENT_POINTS,
  isReadyToGraduate,
  OCCUPATIONS,
  predicateOf,
  WAITING_TIMES,
  type ActivityKind,
  type GraduationFacts,
  type Occupation,
  type Predicate,
  type TogaSize,
  type WaitingTime,
} from "@/lib/academic/graduation";
import type { Json, Tables } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/service";

type Answer<T> = { data: T | null; error: { code: string } | null };
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read graduation: ${error?.code ?? "empty"}`);
  return data;
}

const missing = z.array(z.object({ code: z.string(), name: z.record(z.string(), z.string()), sks: z.number() }));
type RegistrationStatus = "submitted" | "approved" | "rejected";
type Row = {
  status: Tables<"students">["status"];
  passed_sks: number;
  gpa: number | null;
  missing: Json;
  thesis: GraduationFacts["thesis"];
  points: number;
  bills_paid: boolean;
  has_thesis_file: boolean;
  library: boolean;
  lab: boolean;
  semesters: number;
  has_failed: boolean;
  registration: string | null;
  graduated_at: string | null;
  predicate: string | null;
};

export type Progress = {
  status: Row["status"];
  missing: { code: string; name: Json; sks: number }[];
  facts: GraduationFacts;
  isReady: boolean;
  /** The latest registration for a yudisium. */
  registration: RegistrationStatus | null;
  graduatedAt: string | null;
  /** The result of the yudisium, or before that what the grades would give now. */
  predicate: Predicate | null;
};

function toProgress(row: Row): Progress {
  const courses = missing.parse(row.missing);
  const gpa = row.gpa === null ? null : Number(row.gpa);
  const facts = {
    passedSks: row.passed_sks,
    gpa,
    missing: courses.length,
    thesis: row.thesis,
    points: row.points,
    billsPaid: row.bills_paid,
    hasThesisFile: row.has_thesis_file,
    library: row.library,
    lab: row.lab,
  };
  return {
    status: row.status,
    missing: courses,
    facts,
    isReady: isReadyToGraduate(facts),
    registration: row.registration as RegistrationStatus | null,
    graduatedAt: row.graduated_at,
    predicate:
      row.registration === "approved"
        ? (row.predicate as Predicate | null)
        : gpa === null
          ? null
          : predicateOf({ gpa, semesters: row.semesters, hasFailed: row.has_failed }),
  };
}

/** Null when this person may not see the student. */
export const getGraduation = cache(async (studentId: string): Promise<Progress | null> => {
  if (!z.uuid().safeParse(studentId).success) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("graduation_progress", { p_student_id: studentId });
  if (error?.message === "not_allowed") return null;
  if (error) throw new Error(`Could not read graduation: ${error.code}`);
  return data[0] ? toProgress(data[0]) : null;
});

export type Candidate = Progress & { id: string; name: string; nim: string; program: Json };

const ORDER = (row: Candidate) =>
  row.status === "graduated" ? 3 : row.registration === "submitted" ? 0 : row.isReady ? 1 : 2;

/** For admins: who waits for a decision comes first, and who has graduated last. */
export const getCandidates = cache(async (): Promise<Candidate[]> => {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("graduation_candidates"))
    .map((row) => ({
      ...toProgress(row),
      id: row.student_id,
      name: row.full_name,
      nim: row.nim,
      program: row.program,
    }))
    .toSorted((a, b) => ORDER(a) - ORDER(b) || b.facts.passedSks - a.facts.passedSks);
});

export type ActivityClaim = {
  id: string;
  studentId: string;
  kind: ActivityKind;
  title: string;
  heldOn: string;
  points: number;
  status: "pending" | "approved" | "rejected";
  note: string | null;
  sentAt: string;
};

const CLAIM_COLUMNS = "id, student_id, kind, title, held_on, points, status, note, created_at";
const toClaim = (
  row: Pick<
    Tables<"activity_claims">,
    "id" | "student_id" | "kind" | "title" | "held_on" | "points" | "status" | "note" | "created_at"
  >,
): ActivityClaim => ({
  id: row.id,
  studentId: row.student_id,
  kind: ACTIVITY_KINDS.find((kind) => kind === row.kind)!,
  title: row.title,
  heldOn: row.held_on,
  points: row.points,
  status: row.status as ActivityClaim["status"],
  note: row.note,
  sentAt: row.created_at,
});

/** What a student sent, the newest first. Row Level Security keeps parents and other people out. */
export async function getClaims(studentId: string): Promise<ActivityClaim[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase
      .from("activity_claims")
      .select(CLAIM_COLUMNS)
      .eq("student_id", studentId)
      .order("created_at", { ascending: false }),
  ).map(toClaim);
}

/** For the dosen wali: every proof of their advisees that waits for them, the oldest first. */
export const getWaitingClaims = cache(async (): Promise<(ActivityClaim & { student: string })[]> => {
  const supabase = await createServerSupabase();
  const [claims, advisees] = await Promise.all([
    supabase.from("activity_claims").select(CLAIM_COLUMNS).eq("status", "pending").order("created_at"),
    supabase.rpc("my_advisees"),
  ]);
  const names = new Map(read(advisees).map((row) => [row.student_id, row.full_name]));
  return read(claims).map((row) => ({ ...toClaim(row), student: names.get(row.student_id) ?? "" }));
});

/** Events the student checked in to, worked out from the total so that advisors see them too. */
export const attendedEvents = (points: number, claims: readonly ActivityClaim[]): number =>
  (points - claims.reduce((sum, claim) => sum + (claim.status === "approved" ? claim.points : 0), 0)) / EVENT_POINTS;

/** The entry year of someone who came to every day of the PKKMB. */
export async function getOrientationYear(studentId: string): Promise<number | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("orientation_certificates")
    .select("students(entry_year)")
    .eq("student_id", studentId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the certificate: ${error.code}`);
  return data?.students.entry_year ?? null;
}

export type Clearance = { kind: "library" | "lab"; isCleared: boolean; note: string | null };

/** What the library and the lab said. Empty for parents, who only see whether it is done. */
export async function getClearances(studentId: string): Promise<Clearance[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase.from("graduation_clearances").select("kind, is_cleared, note").eq("student_id", studentId),
  ).map((row) => ({ kind: row.kind as Clearance["kind"], isCleared: row.is_cleared, note: row.note }));
}

export type Period = { opensAt: string; closesAt: string };

/** The yudisium period of the active semester. */
export const getPeriod = cache(async (): Promise<Period | null> => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("graduation_periods")
    .select("opens_at, closes_at, semesters!inner(is_active)")
    .eq("semesters.is_active", true)
    .maybeSingle();
  if (error) throw new Error(`Could not read the yudisium period: ${error.code}`);
  return data && { opensAt: data.opens_at, closesAt: data.closes_at };
});

export type Registration = {
  id: string;
  status: RegistrationStatus;
  sentAt: string;
  decidedAt: string | null;
  note: string | null;
  /** Fixed on the day of the yudisium. */
  result: { passedSks: number; gpa: number; semesters: number; predicate: Predicate | null; code: string } | null;
};

/** The latest registration of a student, for the student, the dosen wali, and admins. */
export const getRegistration = cache(async (studentId: string): Promise<Registration | null> => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("graduation_registrations")
    .select("id, status, created_at, decided_at, note, passed_sks, gpa, semesters, predicate, code")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`Could not read the registration: ${error.code}`);
  const row = data[0];
  if (!row) return null;
  return {
    id: row.id,
    status: row.status as RegistrationStatus,
    sentAt: row.created_at,
    decidedAt: row.decided_at,
    note: row.note,
    result: row.code
      ? {
          passedSks: row.passed_sks!,
          gpa: Number(row.gpa),
          semesters: row.semesters!,
          predicate: row.predicate as Predicate | null,
          code: row.code,
        }
      : null,
  };
});

export type Seat = { id: string; toga: TogaSize; guests: number; number: number; checkedInAt: string | null };
export type Ceremony = {
  id: string;
  startsAt: string;
  endsAt: string;
  location: string;
  quota: number;
  taken: number;
  registrationClosesAt: string;
  /** Only for the student who is asked about. */
  own: Seat | null;
};

const SEAT_COLUMNS = "id, ceremony_id, toga_size, guests, seat_number, checked_in_at";
const toSeat = (
  row: Pick<Tables<"ceremony_registrations">, "id" | "toga_size" | "guests" | "seat_number" | "checked_in_at">,
): Seat => ({
  id: row.id,
  toga: row.toga_size as TogaSize,
  guests: row.guests,
  number: row.seat_number,
  checkedInAt: row.checked_in_at,
});

/** Every wisuda, the soonest first, with the seat of one student. */
export const getCeremonies = cache(async (studentId: string | null): Promise<Ceremony[]> => {
  const supabase = await createServerSupabase();
  const [ceremonies, seats, own] = await Promise.all([
    supabase.from("ceremonies").select("id, starts_at, ends_at, location, quota, registration_closes_at"),
    supabase.rpc("ceremony_seats"),
    studentId
      ? supabase.from("ceremony_registrations").select(SEAT_COLUMNS).eq("student_id", studentId)
      : { data: [], error: null },
  ]);
  const taken = new Map(read(seats).map((row) => [row.ceremony_id, row.taken]));
  const mine = new Map(read(own).map((row) => [row.ceremony_id, toSeat(row)]));
  return read(ceremonies)
    .map((row) => ({
      id: row.id,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      location: row.location,
      quota: row.quota,
      taken: taken.get(row.id) ?? 0,
      registrationClosesAt: row.registration_closes_at,
      own: mine.get(row.id) ?? null,
    }))
    .toSorted((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
});

export type Graduate = Seat & { name: string; nim: string };

/** For admins: everyone with a seat, in the order of the seats. */
export async function getSeats(ceremonyId: string): Promise<Graduate[]> {
  const supabase = await createServerSupabase();
  return read(
    await supabase
      .from("ceremony_registrations")
      .select(`${SEAT_COLUMNS}, students(nim, profiles(full_name))`)
      .eq("ceremony_id", ceremonyId)
      .order("seat_number"),
  ).map((row) => ({ ...toSeat(row), name: row.students.profiles.full_name, nim: row.students.nim }));
}

export async function hasAnsweredTracer(): Promise<boolean> {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("has_answered_tracer"));
}

const counts = z.record(z.string(), z.number());
export type TracerResults = {
  graduates: number;
  responses: number;
  /** Null while the database keeps them hidden. */
  answers: {
    occupations: Record<Occupation, number>;
    waits: Record<WaitingTime, number>;
    relevance: number | null;
    preparation: number;
  } | null;
};

/** Totals only, for admins. */
export async function getTracerResults(): Promise<TracerResults> {
  const supabase = await createServerSupabase();
  const row = read(await supabase.rpc("tracer_results"))[0]!;
  const count = <T extends string>(keys: readonly T[], value: Json) => {
    const found = counts.parse(value);
    return Object.fromEntries(keys.map((key) => [key, found[key] ?? 0])) as Record<T, number>;
  };
  return {
    graduates: row.graduates,
    responses: row.responses,
    // The generated types do not know that these can be empty.
    answers:
      (row.occupations as Json) === null
        ? null
        : {
            occupations: count(OCCUPATIONS, row.occupations),
            waits: count(WAITING_TIMES, row.waits),
            relevance: (row.relevance as number | null) === null ? null : Number(row.relevance),
            preparation: Number(row.preparation),
          },
  };
}

export type VerifiedGraduation = {
  name: string;
  program: Json;
  degree: string;
  graduatedAt: string;
  predicate: Predicate | null;
};

/** For the public page, which has no login. The code itself is the permission. */
export async function verifyGraduation(code: string): Promise<VerifiedGraduation | null> {
  const row = read(await createServiceSupabase().rpc("verify_graduation", { p_code: code }))[0];
  return row
    ? {
        name: row.full_name,
        program: row.program,
        degree: row.degree,
        graduatedAt: row.graduated_at,
        predicate: row.predicate as Predicate | null,
      }
    : null;
}
