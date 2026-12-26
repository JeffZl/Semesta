import { z } from "zod";

import { isIsoDate } from "@/lib/academic/dates";

export const NOTE_KINDS = ["place", "question"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

const day = z.string().refine(isIsoDate, { error: "invalid_dates" });
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "invalid_dates" });
const line = (error: string) => z.string().trim().min(1, { error }).max(200, { error });
const hint = z.string().trim().max(1000, { error: "too_long" });
/** Empty for a new one. */
const maybeId = z.uuid({ error: "not_found" }).nullable();

export const orientationDay = z
  .object({
    dayId: maybeId,
    title: line("title_required"),
    date: day,
    startTime: clock,
    endTime: clock,
    location: line("location_required"),
    bring: hint,
    wear: hint,
  })
  .refine(({ startTime, endTime }) => endTime > startTime, { error: "invalid_dates" });

export const orientationGroup = z.object({ groupId: maybeId, mentorId: z.uuid({ error: "mentor_required" }) });

export const placement = z.object({
  studentId: z.uuid({ error: "not_found" }),
  groupId: z.uuid({ error: "group_required" }),
});

export const presence = z.object({
  dayId: z.uuid({ error: "not_found" }),
  studentId: z.uuid({ error: "not_found" }),
  isPresent: z.boolean({ error: "not_allowed" }),
});

export const campusNote = z.object({
  noteId: maybeId,
  kind: z.enum(NOTE_KINDS, { error: "not_allowed" }),
  title: line("title_required"),
  body: z.string().trim().min(1, { error: "body_required" }).max(2000, { error: "body_required" }),
});
