import "server-only";

import { cache } from "react";
import { z } from "zod";

import { rows } from "@/features/admin/queries";
import type { ScoreParts } from "@/lib/academic/grades";
import type { Term } from "@/lib/academic/semester";
import type { Role } from "@/lib/auth/roles";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/service";

import { SERVICE_ERRORS, type ServiceError } from "./errors";
import { LETTER_KINDS, REQUEST_KINDS, type LetterKind, type RequestKind } from "./kinds";

const REQUEST_STATUSES = ["advisor", "admin", "approved", "rejected"] as const;
const APPEAL_STATUSES = ["lecturer", "admin", "kept", "corrected", "refused"] as const;
const known = <T extends string>(values: readonly T[], value: string): T => {
  const found = values.find((item) => item === value);
  if (!found) throw new Error(`Unknown value: ${value}`);
  return found;
};

/** Own requests for a student, the cuti of advisees for a dosen wali, and all of them for an admin. */
export const getRequests = cache(async () => {
  const supabase = await createServerSupabase();
  return rows(await supabase.rpc("request_list")).map((row) => ({
    id: row.request_id,
    studentId: row.student_id,
    student: row.student_name,
    nim: row.nim,
    program: row.program,
    kind: known(REQUEST_KINDS, row.kind),
    status: known(REQUEST_STATUSES, row.status),
    reason: row.reason,
    sentAt: row.sent_at,
    // The generated types do not know that these can be empty.
    advisorNote: row.advisor_note as string | null,
    note: row.note as string | null,
    decidedAt: row.decided_at as string | null,
    code: row.code as string | null,
    /** Who an introduction letter is for. */
    recipient: row.recipient as string | null,
    recipientCity: row.recipient_city as string | null,
    year: row.academic_year,
    term: row.term,
  }));
});
export type ServiceRequest = Awaited<ReturnType<typeof getRequests>>[number];

/** Which requests a student can make now. The value says why not, or is null. */
export async function getRequestOptions(): Promise<Record<RequestKind, ServiceError | null>> {
  const supabase = await createServerSupabase();
  const found = new Map(
    rows(await supabase.rpc("my_request_options")).map((row) => [row.kind, row.block as string | null]),
  );
  const block = (kind: RequestKind): ServiceError | null => {
    // Without a row the account has no student data.
    if (!found.has(kind)) return "not_allowed";
    const code = found.get(kind);
    return code ? (SERVICE_ERRORS.find((item) => item === code) ?? "unavailable") : null;
  };
  return {
    active_letter: block("active_letter"),
    internship_letter: block("internship_letter"),
    research_letter: block("research_letter"),
    study_leave: block("study_leave"),
  };
}

const grade = z.object({
  assignment: z.number(),
  uts: z.number(),
  uas: z.number(),
  final: z.number(),
  letter: z.string(),
});
export type AppealGrade = z.infer<typeof grade>;

/** Own appeals for a student, those of their classes for a lecturer, and all of them for an admin. */
export const getAppeals = cache(async () => {
  const supabase = await createServerSupabase();
  return rows(await supabase.rpc("appeal_list")).map((row) => ({
    id: row.appeal_id,
    classId: row.class_id,
    course: row.course,
    section: row.section,
    student: row.student_name,
    nim: row.nim,
    reason: row.reason,
    status: known(APPEAL_STATUSES, row.status),
    sentAt: row.sent_at,
    before: grade.parse(row.before),
    /** The proposal, or what became of the grade. */
    after: row.after === null ? null : grade.parse(row.after),
    weights: {
      assignment: row.weight_assignment,
      uts: row.weight_uts,
      uas: row.weight_uas,
    } satisfies ScoreParts<number>,
    isUasBlocked: row.is_uas_blocked,
    lecturerNote: row.lecturer_note as string | null,
    adminNote: row.admin_note as string | null,
    decidedAt: row.decided_at as string | null,
  }));
});
export type Appeal = Awaited<ReturnType<typeof getAppeals>>[number];

/** Grades of the signed-in student that can still be appealed. */
export const getAppealable = cache(async () => {
  const supabase = await createServerSupabase();
  return rows(await supabase.rpc("appealable_classes")).map((row) => ({
    classId: row.class_id,
    course: row.course,
    section: row.section,
    letter: row.letter,
    closesAt: row.closes_at,
  }));
});

/** Whose turn it is. Students never decide. */
export const waitsFor = (role: Role, status: ServiceRequest["status"] | Appeal["status"]): boolean =>
  (role === "admin" && status === "admin") || (role === "lecturer" && (status === "advisor" || status === "lecturer"));

export async function countWaitingServices(role: "lecturer" | "admin"): Promise<number> {
  const [requests, appeals] = await Promise.all([getRequests(), getAppeals()]);
  return [...requests, ...appeals].filter(({ status }) => waitsFor(role, status)).length;
}

export type Letter = {
  kind: LetterKind;
  name: string;
  program: Json;
  year: string;
  term: Term;
  issuedAt: string;
  recipient: string | null;
};

/** For the public page, which has no login. The code itself is the permission. */
export async function verifyLetter(code: string): Promise<Letter | null> {
  const row = rows(await createServiceSupabase().rpc("verify_letter", { p_code: code }))[0];
  return row
    ? {
        kind: known(LETTER_KINDS, row.kind),
        name: row.full_name,
        program: row.program,
        year: row.academic_year,
        term: row.term,
        issuedAt: row.issued_at,
        recipient: row.recipient as string | null,
      }
    : null;
}
