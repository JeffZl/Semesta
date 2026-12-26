import { z } from "zod";

import { isIsoDate, weekdayOf } from "@/lib/academic/dates";
import { Constants } from "@/lib/supabase/database.types";

/** Codes from the forms and from the database. */
export const ADMIN_ERRORS = [
  "required",
  "too_long",
  "invalid_code",
  "invalid_number",
  "invalid_date",
  "not_monday",
  "end_before_start",
  "duplicate",
  "in_use",
  "not_found",
  "invalid_time",
  "room_required",
  "lecturer_busy",
  "room_busy",
  "capacity_too_small",
  "wrong_order",
  "second_day_required",
  "short_semester",
  "demo_row_protected",
  "not_allowed",
  "unavailable",
] as const;
export type AdminError = (typeof ADMIN_ERRORS)[number];

export const toAdminError = (value: unknown): AdminError =>
  ADMIN_ERRORS.find((code) => code === value) ?? "unavailable";

/** Forms send text only. These turn it into checked values. */
const text = (max: number) =>
  z.string({ error: "required" }).trim().min(1, { error: "required" }).max(max, { error: "too_long" });
const optionalText = (max: number) => z.string().trim().max(max, { error: "too_long" }).optional().default("");
const code = text(20).regex(/^[A-Za-z0-9.-]+$/, { error: "invalid_code" });
const pick = z.uuid({ error: "required" });
const date = z.string({ error: "invalid_date" }).refine(isIsoDate, { error: "invalid_date" });
const whole = (min: number, max: number) =>
  z
    .string({ error: "required" })
    .trim()
    .regex(/^\d{1,9}$/, { error: "invalid_number" })
    .transform(Number)
    .refine((value) => value >= min && value <= max, { error: "invalid_number" });
const oneOf = <const T extends readonly [string, ...string[]]>(values: T) => z.enum(values, { error: "required" });
const names = { nameId: text(120), nameEn: optionalText(120), nameZh: optionalText(120) };
const emptyToNull = <T extends z.ZodType>(schema: T) =>
  z
    .union([z.literal("").transform(() => null), schema])
    .optional()
    .default(null as never);

const { calendar_kind, course_kind, semester_term } = Constants.public.Enums;
export const DEGREES = ["D3", "D4", "S1", "S2", "S3"] as const;
export const YES_NO = ["yes", "no"] as const;

export const SCHEMAS = {
  faculty: z.object({ code, ...names }),
  program: z.object({
    facultyId: pick,
    code,
    ...names,
    degree: oneOf(DEGREES),
    registrationFee: whole(0, 999_999_999),
    feePerSks: whole(0, 999_999_999),
  }),
  semester: z
    .object({
      firstYear: whole(2000, 2200),
      term: oneOf(semester_term),
      startsOn: date,
      endsOn: date,
      krsOpensOn: date,
      krsLastDay: date,
    })
    .refine((value) => weekdayOf(value.startsOn) === 1, { error: "not_monday", path: ["startsOn"] })
    .refine((value) => value.endsOn > value.startsOn, { error: "end_before_start", path: ["endsOn"] })
    .refine((value) => value.krsLastDay >= value.krsOpensOn, { error: "end_before_start", path: ["krsLastDay"] }),
  course: z.object({
    programId: pick,
    code,
    ...names,
    sks: whole(1, 6),
    recommendedSemester: whole(1, 8),
    isRequired: oneOf(YES_NO),
    kind: oneOf(course_kind),
  }),
  prerequisite: z.object({ courseId: pick, requiredCourseId: pick }),
  newClass: z.object({
    semesterId: pick,
    courseId: pick,
    lecturerId: pick,
    section: text(10),
    capacity: whole(1, 500),
    // The class of a thesis or an internship has no weekly time. The database asks for these when the course needs them.
    weekday: emptyToNull(whole(1, 7)),
    // Only in a semester antara, which has two meetings a week.
    secondWeekday: emptyToNull(whole(1, 7)),
    startTime: emptyToNull(z.string().regex(/^\d{2}:\d{2}$/, { error: "invalid_time" })),
    endTime: emptyToNull(z.string().regex(/^\d{2}:\d{2}$/, { error: "invalid_time" })),
    room: optionalText(100),
  }),
  class: z.object({ lecturerId: pick, section: text(10), capacity: whole(1, 500) }),
  student: z.object({
    fullName: text(200),
    number: code,
    programId: pick,
    entryYear: whole(1950, 2200),
    advisorId: emptyToNull(z.uuid({ error: "required" })),
  }),
  lecturer: z.object({ fullName: text(200), number: code, facultyId: pick }),
  calendarItem: z
    .object({ semesterId: pick, kind: oneOf(calendar_kind), startsOn: date, endsOn: date, ...names })
    .refine((value) => value.endsOn >= value.startsOn, { error: "end_before_start", path: ["endsOn"] }),
} as const;

export type Entity = keyof typeof SCHEMAS;
export const isEntity = (value: unknown): value is Entity => typeof value === "string" && Object.hasOwn(SCHEMAS, value);
export type FormValues = Record<string, string>;
