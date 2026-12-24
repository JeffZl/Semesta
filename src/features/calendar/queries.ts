import "server-only";

import { cache } from "react";

import type { IsoDate } from "@/lib/academic/dates";
import type { Term } from "@/lib/academic/semester";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

import type { CalendarKind } from "./kinds";

export type CalendarItem = {
  id: string;
  semesterId: string;
  title: Json;
  kind: CalendarKind;
  startsOn: IsoDate;
  endsOn: IsoDate;
};
export type SemesterOption = { id: string; academicYear: string; term: Term; startsOn: IsoDate; isActive: boolean };

export const getCalendarItems = cache(async (): Promise<CalendarItem[]> => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("calendar_items")
    .select("id, semester_id, title, kind, starts_on, ends_on")
    .order("starts_on")
    .order("ends_on")
    .order("id");
  if (error) throw new Error(`Could not read the calendar: ${error.code}`);
  return data.map((row) => ({
    id: row.id,
    semesterId: row.semester_id,
    title: row.title,
    kind: row.kind,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
  }));
});

export const getSemesters = cache(async (): Promise<SemesterOption[]> => {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("semesters")
    .select("id, academic_year, term, starts_on, is_active")
    .order("starts_on");
  if (error) throw new Error(`Could not read semesters: ${error.code}`);
  return data.map((row) => ({
    id: row.id,
    academicYear: row.academic_year,
    term: row.term,
    startsOn: row.starts_on,
    isActive: row.is_active,
  }));
});
