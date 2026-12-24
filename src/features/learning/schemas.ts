import { z } from "zod";

import { isIsoDate } from "@/lib/academic/dates";
import { FILE_EXTENSIONS } from "@/lib/files/file-types";

/** Codes from the forms, the file check, and the database functions. */
export const LEARNING_ERRORS = [
  "title_required",
  "body_required",
  "session_required",
  "target_required",
  "too_long",
  "file_or_link",
  "link_invalid",
  "file_required",
  "file_type",
  "file_size",
  "upload_failed",
  "upload_missing",
  "upload_limit",
  "due_required",
  "due_in_past",
  "deadline_passed",
  "already_final",
  "deadline_not_passed",
  "nothing_to_publish",
  "has_submissions",
  "invalid_score",
  "reason_required",
  "note_required",
  "leave_too_late",
  "leave_exists",
  "already_present",
  "already_reviewed",
  "session_cancelled",
  "not_found",
  "not_allowed",
  "unavailable",
] as const;
export type LearningError = (typeof LEARNING_ERRORS)[number];
export const toLearningError = (value: unknown): LearningError =>
  LEARNING_ERRORS.find((code) => code === value) ?? "unavailable";

export type LearningResult = { ok: true } | { ok: false; code: LearningError };

const title = z.string().trim().min(1, { error: "title_required" }).max(200, { error: "title_required" });
const uploadId = z.uuid().nullable();

export const uploadSchema = z.object({
  bucket: z.enum(["materials", "submissions", "leave-letters", "theses", "event-posters"]),
  targetId: z.uuid(),
  extension: z.enum(FILE_EXTENSIONS, { error: "file_type" }),
});

export const materialSchema = z
  .object({
    materialId: z.uuid().nullable(),
    sessionId: z.uuid({ error: "session_required" }),
    title,
    source: z.enum(["file", "link"]),
    url: z.string().trim().max(500, { error: "link_invalid" }),
    isPublished: z.boolean(),
  })
  .refine(({ source, url }) => source === "file" || z.url({ protocol: /^https$/ }).safeParse(url).success, {
    error: "link_invalid",
    path: ["url"],
  });
export type MaterialInput = z.infer<typeof materialSchema>;

export const assignmentSchema = z.object({
  assignmentId: z.uuid().nullable(),
  classId: z.uuid(),
  sessionId: z.union([z.uuid(), z.literal("")]),
  title,
  instructions: z.string().trim().max(5000, { error: "too_long" }),
  dueDate: z.string().refine(isIsoDate, { error: "due_required" }),
  dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "due_required" }),
  allowLate: z.boolean(),
  removeAttachment: z.boolean(),
});
export type AssignmentInput = z.infer<typeof assignmentSchema>;

export const withUpload = z.object({ uploadId });

/** Typed text such as "87,5" or "87.5". */
export const reviewSchema = z.object({
  submissionId: z.uuid(),
  score: z
    .string()
    .trim()
    .regex(/^\d{1,3}([.,]\d{1,2})?$/, { error: "invalid_score" })
    .transform((value) => Number(value.replace(",", ".")))
    .refine((value) => value <= 100, { error: "invalid_score" }),
  feedback: z.string().trim().max(2000, { error: "too_long" }),
});

export const announcementSchema = z
  .object({
    scope: z.enum(["class", "program", "all"]),
    targetId: z.union([z.uuid(), z.literal("")]),
    title,
    body: z.string().trim().min(1, { error: "body_required" }).max(5000, { error: "too_long" }),
  })
  .refine(({ scope, targetId }) => scope === "all" || targetId !== "", {
    error: "target_required",
    path: ["targetId"],
  });
export type AnnouncementInput = z.infer<typeof announcementSchema>;
