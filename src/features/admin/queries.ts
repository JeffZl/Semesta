import "server-only";

import { getLocale, getTranslations } from "next-intl/server";
import { cache } from "react";

import { localized } from "@/i18n/localized";
import type { Term } from "@/lib/academic/semester";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

import type { Option } from "./fields";

type Answer<T> = { data: T | null; error: { code: string } | null };

/** Row Level Security already limits every read. A failed read shows the error page. */
export function rows<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read admin data: ${error?.code ?? "empty"}`);
  return data;
}

export const nameValues = (name: Json) => ({
  nameId: localized(name, "id"),
  nameEn: name && typeof name === "object" && !Array.isArray(name) && typeof name.en === "string" ? name.en : "",
  nameZh: name && typeof name === "object" && !Array.isArray(name) && typeof name.zh === "string" ? name.zh : "",
});

export const getFaculties = cache(async () => {
  const supabase = await createServerSupabase();
  return rows(await supabase.from("faculties").select("id, code, name").order("code"));
});

export const getPrograms = cache(async () => {
  const supabase = await createServerSupabase();
  return rows(await supabase.from("study_programs").select("*").order("code"));
});

export const getLecturers = cache(async () => {
  const supabase = await createServerSupabase();
  const found = rows(await supabase.from("lecturer_directory").select("id, full_name").order("full_name"));
  return found.flatMap((row) => (row.id && row.full_name ? [{ id: row.id, name: row.full_name }] : []));
});

export async function facultyOptions(): Promise<Option[]> {
  const locale = await getLocale();
  return (await getFaculties()).map(({ id, name }) => ({ value: id, label: localized(name, locale) }));
}

export async function programOptions(): Promise<Option[]> {
  const locale = await getLocale();
  return (await getPrograms()).map(({ id, name }) => ({ value: id, label: localized(name, locale) }));
}

export const lecturerOptions = async (): Promise<Option[]> =>
  (await getLecturers()).map(({ id, name }) => ({ value: id, label: name }));

export async function semesterName(term: Term, year: string): Promise<string> {
  const t = await getTranslations("semester");
  return t("name", { term: t(`terms.${term}`), year });
}
