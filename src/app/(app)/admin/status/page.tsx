import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { LinkSelect } from "@/components/link-select";
import { StatusBadge } from "@/components/status-badge";
import { matches, pageOf, Pager, queryOf, SearchForm } from "@/features/admin/list-parts";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { getPrograms } from "@/features/admin/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import { getStudentStatuses } from "@/features/status/queries";
import { CloseKrsButton, StatusDialog } from "@/features/status/status-dialogs";
import { localized } from "@/i18n/localized";
import { STUDENT_STATUSES } from "@/lib/academic/status";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("status");

const FILTERS = [...STUDENT_STATUSES, "pending"] as const;

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const params = await searchParams;
  const t = await getTranslations("studentStatus");
  const status = await getTranslations("status.student");
  const admin = await getTranslations("admin");
  const names = await getTranslations("semester");
  const locale = await getLocale();
  const [semester, all, programs] = await Promise.all([getActiveSemester(), getStudentStatuses(), getPrograms()]);
  const programName = new Map(programs.map(({ id, name }) => [id, localized(name, locale)]));

  const matching = (filter: string) => all.filter((row) => (row.status ?? "pending") === filter);
  const filter = FILTERS.find((value) => value === params.view);
  const query = queryOf(params);
  const found = (filter ? matching(filter) : all).filter((row) => matches(query, row.name, row.nim));
  const { page, pages, shown } = pageOf(found, params);
  const list = { path: "/admin/status", view: filter ?? "", query };
  // Nobody has to take a semester antara, so there is nobody to set to Non-Aktif.
  const isKrsOver = semester !== null && semester.term !== "antara" && new Date(semester.krs_closes_at) <= new Date();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} />
      <p className="text-muted-foreground">
        {semester
          ? names("name", { term: names(`terms.${semester.term}`), year: semester.academic_year })
          : t("admin.noSemester")}
      </p>
      {semester?.term === "antara" ? <p className="max-w-[70ch]">{t("admin.short")}</p> : null}
      {isKrsOver ? <CloseKrsButton semesterId={semester.id} /> : null}
      <div className="flex flex-col gap-3 md:flex-row">
        <div className="md:w-64">
          <LinkSelect
            label={t("admin.filter")}
            value={filter ?? ""}
            options={[
              { value: "", label: t("admin.all", { count: all.length }), href: "/admin/status" },
              ...FILTERS.map((value) => ({
                value,
                label: t("admin.option", { status: status(value), count: matching(value).length }),
                href: `/admin/status?view=${value}`,
              })),
            ]}
          />
        </div>
        <SearchForm {...list} />
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {admin("found", { count: found.length })}
      </p>
      {shown.length === 0 ? (
        <p className="text-muted-foreground">{admin("empty.search")}</p>
      ) : (
        <DataTable
          label={t("title")}
          rows={shown}
          rowKey={({ id }) => id}
          columns={[
            {
              key: "name",
              label: admin("columns.name"),
              isTitle: true,
              cell: (row) => (
                <Person name={row.name}>
                  <Link
                    href={`/admin/status/${row.id}`}
                    className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                  >
                    {row.name}
                  </Link>
                </Person>
              ),
            },
            {
              key: "nim",
              label: admin("columns.nim"),
              isExtra: true,
              cell: (row) => <span className="whitespace-nowrap tabular-nums">{row.nim}</span>,
            },
            {
              key: "program",
              label: admin("columns.program"),
              isExtra: true,
              cell: (row) => programName.get(row.programId) ?? "",
            },
            {
              key: "status",
              label: admin("columns.status"),
              cell: (row) => (
                <div className="flex flex-col gap-1 max-md:items-end">
                  <StatusBadge status={`student.${row.status ?? "pending"}`} className="self-start max-md:self-end" />
                  {row.reason ? <span className="text-sm text-muted-foreground">{row.reason}</span> : null}
                </div>
              ),
            },
            {
              key: "action",
              label: admin("columns.actions"),
              isAction: true,
              cell: (row) => (row.standing === "graduated" || !semester ? null : <StatusDialog student={row} />),
            },
          ]}
        />
      )}
      <Pager {...list} page={page} pages={pages} />
    </div>
  );
}
