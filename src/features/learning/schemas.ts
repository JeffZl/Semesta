import { z } from "zod";

import { isIsoDate } from "@/lib/academic/dates";
import { LARGEST_GROUP, SMALLEST_GROUP } from "@/lib/academic/groups";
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
  "scored_by_lecturer",
  "has_submissions",
  "invalid_score",
  "reason_required",
  "note_required",
  "leave_too_late",
  "leave_exists",
  "already_present",
  "already_reviewed",
  "session_cancelled",
  "group_size_invalid",
  "group_size_in_use",
  "group_change_late",
  "groups_close_required",
  "groups_close_past",
  "groups_close_late",
  "groups_closed",
  "group_full",
  "group_required",
  "group_submitted",
  "already_in_group",
  "task_limit",
  "syllabus_incomplete",
  "syllabus_final",
  "syllabus_exists",
  "journal_final",
  "journal_too_early",
  "too_many_lines",
  "rubric_in_use",
  "rubric_count",
  "criterion_required",
  "rubric_total",
  "invalid_points",
  "posting_stopped",
  "posting_too_fast",
  "posting_limit",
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
  bucket: z.enum([
    "materials",
    "submissions",
    "leave-letters",
    "theses",
    "internships",
    "event-posters",
    "activity-proofs",
  ]),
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

const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
const groupSize = z
  .string()
  .regex(/^\d{1,2}$/, { error: "group_size_invalid" })
  .refine((value) => Number(value) >= SMALLEST_GROUP && Number(value) <= LARGEST_GROUP, {
    error: "group_size_invalid",
  });

const assignmentFields = z.object({
  assignmentId: z.uuid().nullable(),
  classId: z.uuid(),
  sessionId: z.union([z.uuid(), z.literal("")]),
  title,
  instructions: z.string().trim().max(5000, { error: "too_long" }),
  dueDate: z.string().refine(isIsoDate, { error: "due_required" }),
  dueTime: z.string().regex(clock, { error: "due_required" }),
  allowLate: z.boolean(),
  removeAttachment: z.boolean(),
  /** Individual work, or who puts the groups together. */
  groupMode: z.enum(["none", "students", "lecturer"]),
  groupMin: groupSize,
  groupMax: groupSize,
  /** Only used when students choose their own group. */
  closeDate: z.string(),
  closeTime: z.string(),
});
export const assignmentSchema = assignmentFields.superRefine((value, context) => {
  const wrong = (path: keyof typeof value, message: LearningError) =>
    context.addIssue({ code: "custom", path: [path], message });
  if (value.groupMode === "none") return;
  if (Number(value.groupMin) > Number(value.groupMax)) wrong("groupMax", "group_size_invalid");
  if (value.groupMode === "lecturer") return;
  if (!isIsoDate(value.closeDate) || !clock.test(value.closeTime)) wrong("closeDate", "groups_close_required");
  else if (`${value.closeDate} ${value.closeTime}` > `${value.dueDate} ${value.dueTime}`) {
    wrong("closeDate", "groups_close_late");
  }
});
export type AssignmentInput = z.infer<typeof assignmentSchema>;

export const withUpload = z.object({ uploadId });

/** Typed text such as "87,5" or "87.5". */
const score = z
  .string()
  .trim()
  .regex(/^\d{1,3}([.,]\d{1,2})?$/, { error: "invalid_score" })
  .transform((value) => Number(value.replace(",", ".")))
  .refine((value) => value <= 100, { error: "invalid_score" });
const feedback = z.string().trim().max(2000, { error: "too_long" });
/** Typed points by criterion, for work with a rubric. The database knows the limit of each one and adds them up. */
const points = z.record(
  z.uuid(),
  z
    .string()
    .trim()
    .regex(/^\d{1,3}([.,]\d{1,2})?$/, { error: "invalid_points" })
    .transform((value) => Number(value.replace(",", "."))),
);
/** One score, or points for a rubric. */
const result = { score: score.nullable(), points: points.nullable().default(null), feedback };
const hasResult = (value: { score: number | null; points: object | null }) =>
  (value.score === null) !== (value.points === null);
export const reviewSchema = z
  .object({ submissionId: z.uuid(), ...result })
  .refine(hasResult, { error: "invalid_score", path: ["score"] });
/** One result for the group, and other scores by student. */
export const groupReviewSchema = z
  .object({ groupId: z.uuid(), ...result, scores: z.record(z.uuid(), score) })
  .refine(hasResult, { error: "invalid_score", path: ["score"] });

/** Whether the points fit together is checked by `rubricProblem`. */
export const rubricSchema = z.object({
  assignmentId: z.uuid(),
  criteria: z
    .array(
      z.object({
        title: z.string().trim().max(100, { error: "too_long" }),
        description: z.string().trim().max(500, { error: "too_long" }),
        points: z
          .string()
          .trim()
          .regex(/^\d{1,3}$/, { error: "rubric_total" })
          .transform(Number),
      }),
    )
    .max(20, { error: "rubric_count" }),
});

export const groupTaskSchema = z.object({
  groupId: z.uuid(),
  taskId: z.uuid().nullable(),
  title,
  assigneeId: z.union([z.uuid(), z.literal("")]),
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
