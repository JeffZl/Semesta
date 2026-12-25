import { z } from "zod";

import {
  isReadyToPublish,
  LONGEST_DESCRIPTION,
  LONGEST_LINE,
  LONGEST_TOPIC,
  MAX_OUTCOMES,
  MAX_READINGS,
  toLines,
} from "@/lib/academic/syllabus";

const lines = (limit: number) =>
  z
    .string()
    .max(limit * (LONGEST_LINE + 2), { error: "too_long" })
    .refine((text) => toLines(text).length <= limit, { error: "too_many_lines" })
    .refine((text) => toLines(text).every((line) => line.length <= LONGEST_LINE), { error: "too_long" });
const text = (limit: number) => z.string().trim().max(limit, { error: "too_long" });

/** Outcomes and references are typed as one item per line. */
export const syllabusSchema = z
  .object({
    classId: z.uuid(),
    description: text(LONGEST_DESCRIPTION),
    outcomes: lines(MAX_OUTCOMES),
    readings: lines(MAX_READINGS),
    lectures: z
      .array(
        z.object({
          number: z.number().int().min(1).max(16),
          topic: text(LONGEST_TOPIC),
          goal: text(LONGEST_LINE),
          activity: text(LONGEST_LINE),
        }),
      )
      .max(16),
    isPublished: z.boolean(),
  })
  .refine((value) => !value.isPublished || isReadyToPublish({ ...value, outcomes: toLines(value.outcomes) }), {
    error: "syllabus_incomplete",
    path: ["isPublished"],
  });
export type SyllabusInput = z.infer<typeof syllabusSchema>;
