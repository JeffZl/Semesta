import { z } from "zod";

import { readHours } from "@/lib/academic/assistants";
import { isIsoDate } from "@/lib/academic/dates";

const text = (error: string, longest: number) => z.string({ error }).trim().min(1, { error }).max(longest, { error });
const id = z.uuid({ error: "not_allowed" });
const places = z
  .string({ error: "invalid_places" })
  .trim()
  .regex(/^([1-9]|10)$/, { error: "invalid_places" })
  .transform(Number);

const common = {
  /** Empty for a new one. */
  vacancyId: id.nullable(),
  description: text("description_required", 2000),
  places,
  closesOn: z.string({ error: "invalid_deadline" }).refine(isIsoDate, { error: "invalid_deadline" }),
};
export const classVacancy = z.object({ classId: z.uuid({ error: "class_required" }), ...common });
export const unitVacancy = z.object({
  unit: text("unit_required", 200),
  location: text("location_required", 200),
  shifts: text("shifts_required", 500),
  ...common,
});

export const application = z.object({ vacancyId: id, reason: text("reason_required", 1000) });

const note = z.string({ error: "note_required" }).trim().max(1000, { error: "note_required" });
export const decision = z
  .object({ applicationId: id, isAccepted: z.boolean({ error: "not_allowed" }), note })
  .refine((values) => values.isAccepted || values.note !== "", { error: "note_required" });
export const ending = z.object({ applicationId: id, note: text("note_required", 1000) });

export const hoursEntry = z.object({
  applicationId: id,
  entryId: id.nullable(),
  workedOn: z.string({ error: "invalid_date" }).refine(isIsoDate, { error: "invalid_date" }),
  hours: z.string({ error: "invalid_hours" }).transform((value, context) => {
    const hours = readHours(value);
    if (hours === null) context.addIssue({ code: "custom", message: "invalid_hours" });
    return hours ?? 0;
  }),
  activity: text("activity_required", 1000),
});

export const hoursReview = z
  .object({
    applicationId: id,
    entryIds: z.array(id).min(1, { error: "not_allowed" }).max(200, { error: "not_allowed" }),
    isConfirmed: z.boolean({ error: "not_allowed" }),
    feedback: note,
  })
  .refine((values) => values.isConfirmed || values.feedback !== "", { error: "note_required" });
