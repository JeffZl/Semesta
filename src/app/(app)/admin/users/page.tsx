import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable, type Column } from "@/components/data-table";
import { ViewLinks } from "@/components/view-links";
import { emptyValues, type Field } from "@/features/admin/fields";
import { matches, pageOf, Pager, queryOf, SearchForm } from "@/features/admin/list-parts";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { facultyOptions, lecturerOptions, programOptions, rows } from "@/features/admin/queries";
import { DeleteButton, RecordDialog } from "@/features/admin/record-dialog";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const generateMetadata = navMetadata("users");

const VIEWS = ["students", "lecturers", "others"] as const;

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
  const query = queryOf(params);

  const t = await getTranslations("admin");
  const nav = await getTranslations("nav.items");
  const [programs, faculties, lecturers] = await Promise.all([programOptions(), facultyOptions(), lecturerOptions()]);
  const people = await getPeople(view, { programs, faculties, lecturers });

  const found = people.filter((row) => matches(query, row.name, row.number));
  const { page, pages, shown } = pageOf(found, params);
  const list = { path: "/admin/users", view, query };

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
          <Person name={row.name}>
            <Link
              href={`/admin/users/${row.studentId}`}
              className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
            >
              {row.name}
            </Link>
          </Person>
        ) : (
          <Person name={row.name} />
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
        <SearchForm {...list} />
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {t("found", { count: found.length })}
      </p>
      {shown.length === 0 ? (
        <p className="text-muted-foreground">{t(query ? "empty.search" : "empty.people")}</p>
      ) : (
        <DataTable label={t(`people.${view}`)} rows={shown} rowKey={(row) => row.id} columns={columns} />
      )}
      <Pager {...list} page={page} pages={pages} />
    </div>
  );
}

type Options = Record<"programs" | "faculties" | "lecturers", readonly { value: string; label: string }[]>;

async function getPeople(view: (typeof VIEWS)[number], options: Options): Promise<Person[]> {
  const supabase = await createServerSupabase();
  const standing = await getTranslations("status.student");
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
      status: standing(row.status),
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
