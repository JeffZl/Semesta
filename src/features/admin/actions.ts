"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { addDays, atJakarta } from "@/lib/academic/dates";
import { academicYearLabel } from "@/lib/academic/semester";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { isEntity, SCHEMAS, toAdminError, type AdminError, type Entity } from "./schemas";

type Result = { ok: true } | { ok: false; code: AdminError; field?: string };
type Client = Awaited<ReturnType<typeof createServerSupabase>>;
type DbResult = { data: unknown; error: { code: string; message: string } | null };

const NOT_ALLOWED: Result = { ok: false, code: "not_allowed" };
const isAdmin = async () => (await getProfile())?.role === "admin";

/** Adds a record, or changes the one with this ID. The database checks the role again. */
export async function saveRecord(entity: unknown, id: unknown, values: unknown): Promise<Result> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  if (!isEntity(entity) || !(id === null || z.uuid().safeParse(id).success)) return { ok: false, code: "unavailable" };

  const parsed = SCHEMAS[entity].safeParse(values);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, code: toAdminError(issue?.message), field: String(issue?.path[0] ?? "") };
  }
  const { data, error } = await write(await createServerSupabase(), entity, id as string | null, parsed.data);
  if (error) return failure(entity, error, "not_found");
  // An update that matched nothing changed nothing.
  if (Array.isArray(data) && data.length === 0) return { ok: false, code: "not_found" };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteRecord(entity: unknown, id: unknown): Promise<Result> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsedId = z.uuid().safeParse(id);
  if (!isEntity(entity) || !parsedId.success) return { ok: false, code: "unavailable" };

  const { data, error } = await remove(await createServerSupabase(), entity, parsedId.data);
  if (error) return failure(entity, error, "in_use");
  if (Array.isArray(data) && data.length === 0) return { ok: false, code: "not_found" };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function activateSemester(id: unknown): Promise<Result> {
  if (!(await isAdmin())) return NOT_ALLOWED;
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) return { ok: false, code: "unavailable" };

  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("activate_semester", { p_semester_id: parsedId.data });
  if (error) return failure("semester", error, "not_found");
  revalidatePath("/", "layout");
  return { ok: true };
}

/** A missing translation is left out, so the page falls back to Indonesian. */
const toName = ({ nameId, nameEn, nameZh }: { nameId: string; nameEn: string; nameZh: string }) => ({
  id: nameId,
  ...(nameEn && { en: nameEn }),
  ...(nameZh && { zh: nameZh }),
});

/** The database function has optional arguments. An empty value means "not given". */
const given = <T>(value: T | null) => value ?? undefined;

async function write(supabase: Client, entity: Entity, id: string | null, input: unknown): Promise<DbResult> {
  switch (entity) {
    case "faculty": {
      const value = input as z.output<typeof SCHEMAS.faculty>;
      const row = { code: value.code, name: toName(value) };
      return id
        ? supabase.from("faculties").update(row).eq("id", id).select("id")
        : supabase.from("faculties").insert(row).select("id");
    }
    case "program": {
      const value = input as z.output<typeof SCHEMAS.program>;
      const row = {
        faculty_id: value.facultyId,
        code: value.code,
        name: toName(value),
        degree: value.degree,
        registration_fee: value.registrationFee,
        fee_per_sks: value.feePerSks,
      };
      return id
        ? supabase.from("study_programs").update(row).eq("id", id).select("id")
        : supabase.from("study_programs").insert(row).select("id");
    }
    case "semester": {
      const value = input as z.output<typeof SCHEMAS.semester>;
      const row = {
        academic_year: academicYearLabel(value.firstYear),
        term: value.term,
        starts_on: value.startsOn,
        ends_on: value.endsOn,
        krs_opens_at: atJakarta(value.krsOpensOn, "00:00").toISOString(),
        // KRS stays open through its last day.
        krs_closes_at: atJakarta(addDays(value.krsLastDay, 1), "00:00").toISOString(),
      };
      return id
        ? supabase.from("semesters").update(row).eq("id", id).select("id")
        : supabase.from("semesters").insert(row).select("id");
    }
    case "course": {
      const value = input as z.output<typeof SCHEMAS.course>;
      const row = {
        study_program_id: value.programId,
        code: value.code,
        name: toName(value),
        sks: value.sks,
        recommended_semester: value.recommendedSemester,
        is_required: value.isRequired === "yes",
        kind: value.kind,
      };
      return id
        ? supabase.from("courses").update(row).eq("id", id).select("id")
        : supabase.from("courses").insert(row).select("id");
    }
    case "prerequisite": {
      const value = input as z.output<typeof SCHEMAS.prerequisite>;
      const found = await supabase
        .from("courses")
        .select("id, study_program_id, recommended_semester")
        .in("id", [value.courseId, value.requiredCourseId]);
      if (found.error) return found;
      const course = found.data.find((row) => row.id === value.courseId);
      const required = found.data.find((row) => row.id === value.requiredCourseId);
      // An earlier semester only, so courses can never wait for each other in a circle.
      if (
        !course ||
        !required ||
        course.study_program_id !== required.study_program_id ||
        required.recommended_semester >= course.recommended_semester
      ) {
        return { data: null, error: { code: "P0001", message: "wrong_order" } };
      }
      return supabase
        .from("course_prerequisites")
        .insert({ course_id: value.courseId, required_course_id: value.requiredCourseId })
        .select("id");
    }
    case "newClass": {
      const value = input as z.output<typeof SCHEMAS.newClass>;
      return supabase.rpc("create_class", {
        p_course_id: value.courseId,
        p_semester_id: value.semesterId,
        p_lecturer_id: value.lecturerId,
        p_section: value.section,
        p_capacity: value.capacity,
        p_weekday: given(value.weekday),
        p_start_time: given(value.startTime),
        p_end_time: given(value.endTime),
        p_room: value.room,
        p_second_weekday: given(value.secondWeekday),
      });
    }
    case "class": {
      const value = input as z.output<typeof SCHEMAS.class>;
      return supabase.rpc("update_class", {
        p_class_id: id ?? "",
        p_lecturer_id: value.lecturerId,
        p_section: value.section,
        p_capacity: value.capacity,
      });
    }
    case "student": {
      const value = input as z.output<typeof SCHEMAS.student>;
      return supabase.rpc("save_person", {
        p_role: "student",
        p_full_name: value.fullName,
        p_number: value.number,
        p_profile_id: given(id),
        p_study_program_id: value.programId,
        p_entry_year: value.entryYear,
        p_advisor_id: given(value.advisorId),
      });
    }
    case "lecturer": {
      const value = input as z.output<typeof SCHEMAS.lecturer>;
      return supabase.rpc("save_person", {
        p_role: "lecturer",
        p_full_name: value.fullName,
        p_number: value.number,
        p_profile_id: given(id),
        p_faculty_id: value.facultyId,
      });
    }
    case "calendarItem": {
      const value = input as z.output<typeof SCHEMAS.calendarItem>;
      const row = {
        semester_id: value.semesterId,
        title: toName(value),
        kind: value.kind,
        starts_on: value.startsOn,
        ends_on: value.endsOn,
      };
      return id
        ? supabase.from("calendar_items").update(row).eq("id", id).select("id")
        : supabase.from("calendar_items").insert(row).select("id");
    }
  }
}

async function remove(supabase: Client, entity: Entity, id: string): Promise<DbResult> {
  switch (entity) {
    case "faculty":
      return supabase.from("faculties").delete().eq("id", id).select("id");
    case "program":
      return supabase.from("study_programs").delete().eq("id", id).select("id");
    case "semester":
      return supabase.from("semesters").delete().eq("id", id).select("id");
    case "course":
      return supabase.from("courses").delete().eq("id", id).select("id");
    case "prerequisite":
      return supabase.from("course_prerequisites").delete().eq("id", id).select("id");
    case "calendarItem":
      return supabase.from("calendar_items").delete().eq("id", id).select("id");
    case "newClass":
    case "class":
      return supabase.rpc("delete_class", { p_class_id: id });
    case "student":
    case "lecturer":
      return supabase.rpc("delete_person", { p_profile_id: id });
  }
}

/** Where to show an error that only the database can find. */
const DUPLICATE_FIELD: Partial<Record<Entity, string>> = {
  faculty: "code",
  program: "code",
  course: "code",
  semester: "firstYear",
  newClass: "section",
  class: "section",
  student: "number",
  lecturer: "number",
  prerequisite: "requiredCourseId",
};
const ERROR_FIELD: Partial<Record<AdminError, string>> = {
  lecturer_busy: "lecturerId",
  room_busy: "room",
  room_required: "room",
  invalid_time: "startTime",
  capacity_too_small: "capacity",
  wrong_order: "requiredCourseId",
};

function failure(entity: Entity, error: NonNullable<DbResult["error"]>, missingReference: AdminError): Result {
  if (error.code === "23505") return { ok: false, code: "duplicate", field: DUPLICATE_FIELD[entity] };
  if (error.code === "23503") return { ok: false, code: missingReference };
  if (error.code === "42501") return NOT_ALLOWED;
  const code = toAdminError(error.message);
  if (code === "unavailable") console.error(`Admin change of ${entity} failed:`, error.code, error.message);
  return { ok: false, code, field: ERROR_FIELD[code] };
}
