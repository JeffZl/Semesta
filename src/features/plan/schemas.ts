import { z } from "zod";

import { GRADE_SCALE } from "@/lib/academic/grades";
import { LAST_SEMESTER } from "@/lib/academic/planner";

export const PLAN_ERRORS = ["plan_invalid", "not_allowed", "unavailable"] as const;
export type PlanError = (typeof PLAN_ERRORS)[number];
export const toPlanError = (value: unknown): PlanError => PLAN_ERRORS.find((code) => code === value) ?? "unavailable";

export const letterSchema = z.enum(GRADE_SCALE.map(({ letter }) => letter));

export const planSchema = z
  .array(
    z.object({
      courseId: z.uuid(),
      semester: z.int().min(1).max(LAST_SEMESTER),
      expected: letterSchema.nullable(),
    }),
  )
  .max(80);
