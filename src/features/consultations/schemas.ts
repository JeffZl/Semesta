import { z } from "zod";

import { MAX_SLOTS, SLOT_MINUTES, slotTimes } from "@/lib/academic/consultations";
import { isIsoDate } from "@/lib/academic/dates";

const isLink = (value: string) => z.url({ protocol: /^https$/ }).safeParse(value).success;

export const openSlotsSchema = z
  .object({
    date: z.string({ error: "date_required" }).refine(isIsoDate, { error: "date_required" }),
    startTime: z.string({ error: "time_required" }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "time_required" }),
    minutes: z.coerce.number().refine((value) => SLOT_MINUTES.some((item) => item === value), {
      error: "invalid_slots",
    }),
    count: z.coerce
      .number({ error: "invalid_slots" })
      .int({ error: "invalid_slots" })
      .min(1, { error: "invalid_slots" })
      .max(MAX_SLOTS, { error: "invalid_slots" }),
    mode: z.enum(["onsite", "online"], { error: "not_allowed" }),
    room: z.string().trim().max(100, { error: "room_required" }),
    meetingUrl: z.string().trim().max(500, { error: "meeting_url_required" }),
  })
  .refine(({ date, startTime, minutes, count }) => slotTimes(date, startTime, minutes, count) !== null, {
    error: "invalid_time",
  })
  .refine(({ mode, room }) => mode === "online" || room !== "", { error: "room_required" })
  .refine(({ mode, meetingUrl }) => mode === "onsite" || isLink(meetingUrl), { error: "meeting_url_required" });

const slotId = z.uuid({ error: "not_allowed" });
export const bookSchema = z.object({
  slotId,
  topic: z.string().trim().min(1, { error: "topic_required" }).max(300, { error: "too_long" }),
});
export const cancelSlotSchema = z.object({ slotId, reason: z.string().trim().max(300, { error: "too_long" }) });
export const noteSchema = z.object({ slotId, note: z.string().trim().max(2000, { error: "too_long" }) });
export const slotIdSchema = slotId;
