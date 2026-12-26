import { z } from "zod";

import { MBKM_KINDS } from "@/lib/academic/mbkm";
import { parseScore } from "@/lib/academic/score";

import type { MbkmError } from "./errors";

const id = z.uuid({ error: "not_allowed" });
const text = (max: number, error: MbkmError) => z.string({ error }).trim().min(1, { error }).max(max, { error });

export const applySchema = z.object({
  kind: z.enum(MBKM_KINDS, { error: "kind_required" }),
  place: text(200, "place_required"),
  location: text(200, "location_required"),
  plan: text(2000, "plan_required"),
  courseIds: z.array(id).min(1, { error: "courses_required" }).max(20, { error: "over_limit" }),
});

export const withdrawSchema = z.object({ mbkmId: id });

/** A no always needs a note. A yes from an admin also names the supervisor, which the database asks for. */
export const reviewSchema = z
  .object({
    mbkmId: id,
    isApproved: z.boolean(),
    note: z.string().trim().max(1000, { error: "too_long" }),
    supervisorId: z.union([z.literal("").transform(() => null), z.uuid({ error: "supervisor_required" })]),
  })
  .refine(({ isApproved, note }) => isApproved || note !== "", { error: "note_required" });

/** One score for every course, as people type it: 87,5 or 87.5. */
export const gradeSchema = z.object({
  mbkmId: id,
  scores: z.record(
    z.uuid(),
    z.string().transform((value, context) => {
      const score = parseScore(value);
      if (typeof score === "number") return score;
      context.addIssue({ code: "custom", message: "invalid_score" });
      return z.NEVER;
    }),
  ),
});
