import { z } from "zod";

/** Codes from the forms, from save_krs_draft, submit_krs, review_krs, and join_waitlist, and from the check of the registration fee. */
export const KRS_ERRORS = [
  "krs_closed",
  "krs_empty",
  "already_submitted",
  "class_not_offered",
  "no_advisor",
  "already_passed",
  "retake_only",
  "has_mbkm",
  "prerequisite_missing",
  "thesis_requirements",
  "internship_requirements",
  "same_course",
  "clash",
  "class_full",
  "over_limit",
  "bill_overdue",
  "registration_unpaid",
  "queue_over",
  "class_has_seats",
  "not_submitted",
  "note_required",
  "not_allowed",
  "unavailable",
] as const;
export type KrsError = (typeof KRS_ERRORS)[number];

export const toKrsError = (value: unknown): KrsError => KRS_ERRORS.find((code) => code === value) ?? "unavailable";

export const choicesSchema = z.array(z.uuid()).max(20);

/** While the KRS can be changed, what is on screen is saved first. */
export const joinSchema = z.object({ classId: z.uuid(), choices: choicesSchema.optional() });

export const reviewSchema = z
  .object({
    krsId: z.uuid(),
    decision: z.enum(["approved", "rejected"]),
    note: z.string().trim().max(500),
  })
  .refine(({ decision, note }) => decision === "approved" || note !== "", { error: "note_required", path: ["note"] });
