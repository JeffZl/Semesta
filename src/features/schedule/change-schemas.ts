import { z } from "zod";

import { isIsoDate } from "@/lib/academic/dates";

/** Codes from the form and from the database functions reschedule_session and cancel_session. */
export const CHANGE_ERRORS = [
  "date_required",
  "time_required",
  "invalid_time",
  "reason_required",
  "room_required",
  "meeting_url_required",
  "lecturer_busy",
  "room_busy",
  "session_over",
  "attendance_started",
  "not_allowed",
  "unavailable",
] as const;
export type ChangeError = (typeof CHANGE_ERRORS)[number];

export const toChangeError = (value: unknown): ChangeError =>
  CHANGE_ERRORS.find((code) => code === value) ?? "unavailable";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "time_required" });
const reason = z.string().trim().min(1, { error: "reason_required" }).max(300, { error: "reason_required" });

export const rescheduleSchema = z
  .object({
    sessionId: z.uuid(),
    date: z.string().refine(isIsoDate, { error: "date_required" }),
    startTime: time,
    endTime: time,
    mode: z.enum(["onsite", "online"]),
    room: z.string().trim().max(100),
    meetingUrl: z.string().trim().max(500),
    reason,
  })
  .refine((value) => value.endTime > value.startTime, { error: "invalid_time", path: ["endTime"] })
  .refine((value) => value.mode === "online" || value.room !== "", { error: "room_required", path: ["room"] })
  .refine((value) => value.mode === "onsite" || z.url({ protocol: /^https$/ }).safeParse(value.meetingUrl).success, {
    error: "meeting_url_required",
    path: ["meetingUrl"],
  });
export type RescheduleInput = z.infer<typeof rescheduleSchema>;

export const cancelSchema = z.object({ sessionId: z.uuid(), reason });
