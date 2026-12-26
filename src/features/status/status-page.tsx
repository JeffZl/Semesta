import { Download } from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { BackLink } from "@/features/learning/class-frame";
import { GPA } from "@/i18n/formats";

import { GpaChart } from "./gpa-chart";
import { getStatusHistory } from "./queries";

type Props = {
  studentId: string;
  /** For advisors and admins: where they came from. */
  backHref?: string;
  /** For parents: which child this is. */
  picker?: React.ReactNode;
  /** For admins: the button that changes the status. */
  children?: React.ReactNode;
};

/** Status Kuliah: one row for every semester, and how the IPS and IPK went. */
export async function StatusPage({ studentId, backHref, picker, children }: Props) {
  const history = await getStatusHistory(studentId);
  if (!history) notFound();
  const t = await getTranslations("studentStatus");
  const names = await getTranslations("semester");
  const grades = await getTranslations("grades");
  const format = await getFormatter();
  const gpa = (value: number | null) => (value === null ? "-" : format.number(value, GPA));
  const rows = history.rows.map((row) => ({
    ...row,
    label: names("name", { term: names(`terms.${row.term}`), year: row.year }),
  }));

  return (
    <div className="flex flex-col gap-6">
      {backHref ? <BackLink href={backHref}>{grades("back")}</BackLink> : null}
      {picker}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h1 className="text-xl font-bold">{backHref ? t("ofStudent", { name: history.student.name }) : t("title")}</h1>
        <div className="flex flex-wrap gap-3">
          {children}
          {rows.length > 0 ? (
            <Button asChild variant="outline">
              <a href={`/api/records/${studentId}/status`} download>
                <Download aria-hidden />
                {grades("download")}
              </a>
            </Button>
          ) : null}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <>
          <DataTable
            label={t("title")}
            rows={rows.toReversed()}
            rowKey={({ id }) => id}
            columns={[
              {
                key: "semester",
                label: t("columns.semester"),
                isTitle: true,
                cell: (row) => (
                  <>
                    {row.label}
                    <span className="block text-sm font-normal text-muted-foreground">
                      {row.number === null ? t("short") : t("number", { number: row.number })}
                    </span>
                  </>
                ),
              },
              {
                key: "status",
                label: t("columns.status"),
                cell: (row) => (
                  <div className="flex flex-col gap-1 max-md:items-end">
                    <StatusBadge status={`student.${row.status ?? "pending"}`} className="self-start max-md:self-end" />
                    {row.status === "on_leave" || row.status === "inactive" || row.status === "withdrawn" ? (
                      <span className="text-sm text-muted-foreground">{row.reason ?? t("noKrs")}</span>
                    ) : null}
                  </div>
                ),
              },
              {
                key: "taken",
                label: t("columns.taken"),
                isNumber: true,
                cell: (row) => format.number(row.sksTaken),
              },
              {
                key: "passed",
                label: t("columns.passed"),
                isNumber: true,
                isExtra: true,
                // Nothing is passed or failed before there are grades.
                cell: (row) => (row.ips === null ? "-" : format.number(row.sksPassed)),
              },
              { key: "ips", label: "IPS", isNumber: true, cell: (row) => gpa(row.ips) },
              { key: "ipk", label: "IPK", isNumber: true, cell: (row) => gpa(row.ipk) },
            ]}
          />
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t("chart.title")}</h2>
            <GpaChart points={rows} />
          </section>
        </>
      )}
    </div>
  );
}
