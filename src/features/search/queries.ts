import "server-only";

import { getLocale, getTranslations } from "next-intl/server";

import { localized } from "@/i18n/localized";
import type { Role } from "@/lib/auth/roles";
import { createServerSupabase } from "@/lib/supabase/server";

import type { SearchResult } from "./types";

/** Classes and people that this person has a page for. The database decides who finds what. */
export async function search(role: Role, query: string): Promise<SearchResult[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("search_app", { p_query: query });
  if (error) throw new Error(`Could not search: ${error.code}`);

  const t = await getTranslations("search");
  const admin = await getTranslations("admin");
  const learning = await getTranslations("learning");
  const names = await getTranslations("semester");
  const locale = await getLocale();
  const classPath = (id: string) => `/${role}/classes/${id}`;

  return data.map((row): SearchResult => {
    const person = { id: `${row.kind}-${row.id}`, group: "people" as const, title: row.name };
    // The generated types do not know which columns are empty for which kind.
    const course = row.course ? localized(row.course, locale) : "";
    if (row.kind === "class") {
      const semester = names("name", { term: names(`terms.${row.term}`), year: row.academic_year });
      return {
        id: `class-${row.id}`,
        group: "classes",
        title: course,
        detail: `${learning("classLine", { code: row.code, section: row.section })}, ${semester}`,
        href: classPath(row.id),
      };
    }
    if (row.kind === "student") {
      return { ...person, detail: t("student", { nim: row.number }), href: `/admin/users/${row.id}` };
    }
    if (row.kind === "lecturer") {
      const query = new URLSearchParams({ view: "lecturers", q: row.number });
      return { ...person, detail: t("lecturer", { nidn: row.number }), href: `/admin/users?${query}` };
    }
    if (row.kind === "advisee") {
      return { ...person, detail: t("advisee", { nim: row.number }), href: `/lecturer/guidance/${row.id}/grades` };
    }
    return {
      ...person,
      detail: admin("className", { course, section: row.section }),
      href: `${classPath(row.class_id)}?tab=people`,
    };
  });
}
