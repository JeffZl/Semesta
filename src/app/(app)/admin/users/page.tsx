import { ChevronLeft, ChevronRight, Search as SearchIcon } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { DataTable, type Column } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ViewLinks } from "@/components/view-links";
import { emptyValues, type Field } from "@/features/admin/fields";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { facultyOptions, lecturerOptions, programOptions, rows } from "@/features/admin/queries";
import { DeleteButton, RecordDialog } from "@/features/admin/record-dialog";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const generateMetadata = navMetadata("users");

const VIEWS = ["students", "lecturers", "others"] as const;
const PAGE_SIZE = 20;

type Person = {
  id: string;
  name: string;
  number: string;
  group: string;
  /** Only for students: the page with their grades. */
  studentId?: string;
  hasLogin: boolean;
  extra: string;
  status: string;
  values: Record<string, string> | null;
};

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const params = await searchParams;
  const view = VIEWS.find((value) => value === params.view) ?? "students";
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";

  const t = await getTranslations("admin");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();
  const [programs, faculties, lecturers] = await Promise.all([programOptions(), facultyOptions(), lecturerOptions()]);
  const people = await getPeople(view, { programs, faculties, lecturers });

  // The whole university is a few hundred people, so searching here is quick and covers name and number.
  const needle = query.toLowerCase();
  const found = people.filter((row) => `${row.name} ${row.number}`.toLowerCase().includes(needle));
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const shown = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const href = (target: number) =>
    `/admin/users?${new URLSearchParams({ view, ...(query && { q: query }), page: String(target) })}`;

  const fields: Record<"students" | "lecturers", Field[]> = {
    students: [
      { name: "fullName", type: "text", hint: "fakePerson" },
      { name: "number", type: "text", isHalf: true },
      { name: "entryYear", type: "number" },
      { name: "programId", type: "select", options: programs },
      { name: "advisorId", type: "select", options: lecturers, isOptional: true },
    ],
    lecturers: [
      { name: "fullName", type: "text", hint: "fakePerson" },
      { name: "number", type: "text" },
      { name: "facultyId", type: "select", options: faculties },
    ],
  };
  const entity = view === "students" ? "student" : "lecturer";
  const formFields = view === "others" ? null : fields[view];

  const columns: Column<Person>[] = [
    {
      key: "name",
      label: t("columns.name"),
      isTitle: true,
      cell: (row) =>
        row.studentId ? (
          <Link
            href={`/admin/users/${row.studentId}`}
            className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
          >
            {row.name}
          </Link>
        ) : (
          row.name
        ),
    },
    {
      key: "number",
      label: t(view === "students" ? "columns.nim" : view === "lecturers" ? "columns.nidn" : "columns.email"),
      cell: (row) => (
        <span className={view === "others" ? undefined : "whitespace-nowrap tabular-nums"}>{row.number}</span>
      ),
    },
    {
      key: "group",
      label: t(view === "students" ? "columns.program" : view === "lecturers" ? "columns.faculty" : "columns.role"),
      cell: (row) => row.group,
    },
    ...(view === "students"
      ? [
          {
            key: "advisor",
            label: t("columns.advisor"),
            isExtra: true,
            cell: (row: Person) => row.extra || t("none"),
          },
          { key: "status", label: t("columns.status"), isExtra: true, cell: (row: Person) => row.status },
        ]
      : []),
    ...(formFields
      ? [
          {
            key: "actions",
            label: t("columns.actions"),
            isAction: true,
            cell: (row: Person) => (
              <>
                <RecordDialog
                  entity={entity}
                  id={row.id}
                  name={row.name}
                  fields={formFields}
                  values={row.values ?? {}}
                />
                {row.hasLogin ? null : <DeleteButton entity={entity} id={row.id} name={row.name} />}
              </>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={nav("users.label")}>
        {formFields ? (
          <RecordDialog key={view} entity={entity} fields={formFields} values={emptyValues(formFields)} />
        ) : null}
      </PageHeader>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">
        <ViewLinks
          label={t("pickPeople")}
          current={view}
          className="self-start"
          options={VIEWS.map((value) => ({ value, label: t(`people.${value}`), href: `/admin/users?view=${value}` }))}
        />
        <form action="/admin/users" className="flex min-w-0 flex-1 gap-2">
          <input type="hidden" name="view" value={view} />
          <Input
            key={`${view}-${query}`}
            type="search"
            name="q"
            defaultValue={query}
            aria-label={t("search")}
            placeholder={t("search")}
          />
          <Button type="submit" variant="outline" size="icon" aria-label={t("searchButton")}>
            <SearchIcon aria-hidden />
          </Button>
        </form>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {t("found", { count: found.length })}
      </p>
      {shown.length === 0 ? (
        <p className="text-muted-foreground">{t(query ? "empty.search" : "empty.people")}</p>
      ) : (
        <DataTable label={t(`people.${view}`)} rows={shown} rowKey={(row) => row.id} columns={columns} />
      )}
      {pages > 1 ? (
        <nav aria-label={t("pages")} className="flex items-center justify-center gap-4">
          <PageLink href={href(page - 1)} isOff={page === 1} label={t("previousPage")}>
            <ChevronLeft aria-hidden />
          </PageLink>
          <span className="text-sm tabular-nums">
            {t("pageOf", { page: format.number(page), pages: format.number(pages) })}
          </span>
          <PageLink href={href(page + 1)} isOff={page === pages} label={t("nextPage")}>
            <ChevronRight aria-hidden />
          </PageLink>
        </nav>
      ) : null}
    </div>
  );
}

type Options = Record<"programs" | "faculties" | "lecturers", readonly { value: string; label: string }[]>;

async function getPeople(view: (typeof VIEWS)[number], options: Options): Promise<Person[]> {
  const supabase = await createServerSupabase();
  const t = await getTranslations("admin");
  const roles = await getTranslations("role");
  const label = (list: Options[keyof Options], id: string | null) =>
    list.find(({ value }) => value === id)?.label ?? "";

  if (view === "students") {
    const students = rows(
      await supabase
        .from("students")
        .select(
          "id, nim, study_program_id, advisor_id, entry_year, status, profiles!inner(id, full_name, auth_user_id)",
        )
        .order("nim"),
    );
    return students.map((row) => ({
      id: row.profiles.id,
      name: row.profiles.full_name,
      number: row.nim,
      group: label(options.programs, row.study_program_id),
      studentId: row.id,
      hasLogin: row.profiles.auth_user_id !== null,
      extra: label(options.lecturers, row.advisor_id),
      status: t(`studentStatus.${row.status}`),
      values: {
        fullName: row.profiles.full_name,
        number: row.nim,
        entryYear: String(row.entry_year),
        programId: row.study_program_id,
        advisorId: row.advisor_id ?? "",
      },
    }));
  }
  if (view === "lecturers") {
    const found = rows(
      await supabase
        .from("lecturers")
        .select("nidn, faculty_id, profiles!inner(id, full_name, auth_user_id)")
        .order("nidn"),
    );
    return found.map((row) => ({
      id: row.profiles.id,
      name: row.profiles.full_name,
      number: row.nidn,
      group: label(options.faculties, row.faculty_id),
      hasLogin: row.profiles.auth_user_id !== null,
      extra: "",
      status: "",
      values: { fullName: row.profiles.full_name, number: row.nidn, facultyId: row.faculty_id },
    }));
  }
  const others = rows(
    await supabase
      .from("profiles")
      .select("id, full_name, email, role")
      .in("role", ["parent", "admin"])
      .order("full_name"),
  );
  return others.map((row) => ({
    id: row.id,
    name: row.full_name,
    number: row.email,
    group: roles(row.role),
    hasLogin: true,
    extra: "",
    status: "",
    values: null,
  }));
}

function PageLink({
  href,
  isOff,
  label,
  children,
}: {
  href: string;
  isOff: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (isOff) {
    return (
      <Button variant="outline" size="icon" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="icon">
      <Link href={href} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}
