import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/features/admin/page-parts";
import { localized } from "@/i18n/localized";

import { getJournalOverview } from "./queries";

/** For admins: which lectures of this semester have no journal yet. */
export async function JournalOverviewPage() {
  const t = await getTranslations("journal.overview");
  const learning = await getTranslations("learning");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();
  const locale = await getLocale();
  const rows = await getJournalOverview(new Date());
  const missing = rows?.reduce((sum, row) => sum + row.missing.length, 0) ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={nav("journals.label")} />
      {!rows ? (
        <p className="text-muted-foreground">{t("noSemester")}</p>
      ) : rows.every(({ due }) => due === 0) ? (
        <p className="text-muted-foreground">{t("notStarted")}</p>
      ) : (
        <>
          <p className="max-w-[70ch] tabular-nums">{t("summary", { count: missing })}</p>
          <DataTable
            label={nav("journals.label")}
            rows={rows}
            rowKey={({ classId }) => classId}
            columns={[
              {
                key: "class",
                label: t("class"),
                isTitle: true,
                cell: (row) => (
                  <Link
                    href={`/admin/classes/${row.classId}/learning?tab=attendance`}
                    className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                  >
                    {learning("classLine", { code: localized(row.course, locale), section: row.section })}
                  </Link>
                ),
              },
              { key: "lecturer", label: t("lecturer"), cell: (row) => row.lecturerName },
              {
                key: "written",
                label: t("written"),
                isNumber: true,
                cell: (row) => t("count", { done: row.due - row.missing.length, total: row.due }),
              },
              {
                key: "missing",
                label: t("missing"),
                cell: (row) =>
                  row.missing.length > 0 ? (
                    <span className="tabular-nums">
                      {t("sessions", { numbers: format.list(row.missing.map((number) => format.number(number))) })}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{t("complete")}</span>
                  ),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
