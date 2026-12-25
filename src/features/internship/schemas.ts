import { z } from "zod";

import { isIsoDate } from "@/lib/academic/dates";
import { parseScore } from "@/lib/academic/score";

import type { InternshipError } from "./errors";

const id = z.uuid({ error: "not_allowed" });
const text = (max: number, error: InternshipError) => z.string({ error }).trim().min(1, { error }).max(max, { error });
const date = (error: InternshipError) => z.string({ error }).refine(isIsoDate, { error });

export const placeSchema = z
  .object({
    enrollmentId: id,
    place: text(200, "place_required"),
    location: text(200, "location_required"),
    plan: text(2000, "plan_required"),
    mentor: text(100, "mentor_required"),
    startsOn: date("invalid_dates"),
    endsOn: date("invalid_dates"),
  })
  .refine(({ startsOn, endsOn }) => startsOn < endsOn, { error: "invalid_dates" });

export const approvalSchema = z.object({
  internshipId: id,
  supervisorId: z.uuid({ error: "supervisor_required" }),
});

/** For sending a place or a report back. */
export const returnSchema = z.object({ internshipId: id, note: text(1000, "note_required") });

export const entrySchema = z.object({
  internshipId: id,
  entryId: z.uuid().nullable(),
  workedOn: date("invalid_date"),
  activity: text(2000, "activity_required"),
});

export const reviewSchema = z
  .object({
    internshipId: id,
    entryIds: z.array(id).min(1, { error: "not_allowed" }).max(400, { error: "not_allowed" }),
    isConfirmed: z.boolean(),
    note: z.string().trim().max(1000, { error: "note_required" }),
  })
  .refine(({ isConfirmed, note }) => isConfirmed || note !== "", { error: "note_required" });

export const reportSchema = z.object({ internshipId: id, uploadId: z.uuid({ error: "file_required" }) });

const score = z.string({ error: "invalid_score" }).transform((value, context) => {
  const parsed = parseScore(value);
  if (typeof parsed === "number") return parsed;
  context.addIssue({ code: "custom", message: "invalid_score" });
  return z.NEVER;
});
export const gradeSchema = z.object({ internshipId: id, field: score, supervisor: score });
