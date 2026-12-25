import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { getPrograms } from "@/features/admin/queries";
import { localized } from "@/i18n/localized";

import type { KrsRow } from "./queries";

type Props = { label: string; rows: readonly KrsRow[]; path: string; canReview?: boolean };

/** Students with the state of their KRS. */
export async function KrsTable({ label, rows, path, canReview = false }: Props) {
  const t = await getTranslations("krs");
  const locale = await getLocale();
  const programs = new Map((await getPrograms()).map(({ id, name }) => [id, localized(name, locale)]));

  return (
    <DataTable
      label={label}
      rows={rows}
      rowKey={(row) => row.studentId}
      columns={[
        { key: "student", label: t("columns.student"), isTitle: true, cell: (row) => <Person name={row.name} /> },
        {
          key: "nim",
          label: t("columns.nim"),
          isExtra: true,
          cell: (row) => <span className="tabular-nums">{row.nim}</span>,
        },
        {
          key: "program",
          label: t("columns.program"),
          isExtra: true,
          cell: (row) => programs.get(row.programId) ?? "",
        },
        {
          key: "status",
          label: t("columns.status"),
          cell: (row) =>
            row.status ? (
              <StatusBadge status={`krs.${row.status}`} />
            ) : (
              <span className="text-muted-foreground">{t("none")}</span>
            ),
        },
        { key: "sks", label: t("columns.sks"), isNumber: true, cell: (row) => row.sks },
        {
          key: "actions",
          label: t("columns.actions"),
          isAction: true,
          cell: (row) => {
            const isWaiting = canReview && row.status === "submitted";
            return (
              <Button asChild variant={isWaiting ? "default" : "outline"}>
                <Link
                  href={`${path}/${row.studentId}`}
                  aria-label={t(isWaiting ? "review.checkLabel" : "review.openLabel", { name: row.name })}
                >
                  {t(isWaiting ? "review.check" : "review.open")}
                </Link>
              </Button>
            );
          },
        },
      ]}
    />
  );
}
