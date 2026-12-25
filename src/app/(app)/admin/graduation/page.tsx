import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { navMetadata, PageHeader } from "@/features/admin/page-parts";
import { graduationStatus } from "@/features/graduation/progress";
import { getCandidates } from "@/features/graduation/queries";
import { confirmGraduation } from "@/features/thesis/actions";
import { StepDialog } from "@/features/thesis/thesis-dialog";
import { GRADUATION_SKS } from "@/lib/academic/graduation";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("graduation");

export default async function Page() {
  await requireRole("admin");
  const t = await getTranslations("graduation");
  const nav = await getTranslations("nav.items");
  const thesis = await getTranslations("status.thesis");
  const format = await getFormatter();
  const candidates = await getCandidates();
  const hasReady = candidates.some(({ isReady, status }) => isReady && status === "active");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={nav("graduation.label")} />
      <p className="max-w-[70ch] text-muted-foreground">{t("hint")}</p>
      {candidates.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <DataTable
          label={nav("graduation.label")}
          rows={candidates}
          rowKey={({ id }) => id}
          columns={[
            {
              key: "student",
              label: t("columns.student"),
              isTitle: true,
              cell: (row) => (
                <Person name={row.name}>
                  <Link
                    href={`/admin/users/${row.id}?view=graduation`}
                    className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                  >
                    {row.name}
                  </Link>
                </Person>
              ),
            },
            { key: "nim", label: t("columns.nim"), isDetail: true, cell: (row) => row.nim },
            {
              key: "sks",
              label: t("columns.sks"),
              isNumber: true,
              cell: (row) => t("of", { have: row.facts.passedSks, need: GRADUATION_SKS }),
            },
            {
              key: "gpa",
              label: t("columns.gpa"),
              isNumber: true,
              cell: (row) =>
                row.facts.gpa === null
                  ? "-"
                  : format.number(row.facts.gpa, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            },
            {
              key: "missing",
              label: t("columns.missing"),
              isNumber: true,
              isExtra: true,
              cell: (row) => format.number(row.facts.missing),
            },
            {
              key: "thesis",
              label: t("columns.thesis"),
              isExtra: true,
              cell: (row) => (row.facts.thesis ? thesis(row.facts.thesis) : t("noThesis")),
            },
            {
              key: "status",
              label: t("columns.status"),
              cell: (row) => <StatusBadge status={graduationStatus(row)} />,
            },
            ...(hasReady
              ? [
                  {
                    key: "action",
                    label: t("columns.action"),
                    isAction: true,
                    cell: (row: (typeof candidates)[number]) =>
                      row.isReady && row.status === "active" ? (
                        <StepDialog
                          label={t("confirm")}
                          title={t("confirmOne", { name: row.name })}
                          name={t("confirmOne", { name: row.name })}
                          body={t("confirmBody")}
                          action={confirmGraduation.bind(null, row.id)}
                        />
                      ) : null,
                  },
                ]
              : []),
          ]}
        />
      )}
    </div>
  );
}
