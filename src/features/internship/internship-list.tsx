import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { InternshipTabs, MbkmList } from "@/features/mbkm/pages";
import { localized } from "@/i18n/localized";
import { internshipTasks, type InternshipTask } from "@/lib/academic/internship";

import { getInternships, type Internship } from "./queries";

type Row = { internship: Internship; tasks: InternshipTask[] };
type Role = "lecturer" | "admin";

/** What waits for this lecturer first, then what is going on, then what is finished. Admins only read. */
export async function InternshipListPage({ role, isMbkm }: { role: Role; isMbkm: boolean }) {
  const nav = await getTranslations("nav.items");
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-xl font-bold">{nav("internship.label")}</h1>
      <InternshipTabs role={role} current={isMbkm ? "mbkm" : "internship"} />
      {isMbkm ? <MbkmList role={role} /> : <InternshipList role={role} />}
    </div>
  );
}

async function InternshipList({ role }: { role: Role }) {
  const t = await getTranslations("internship.list");
  const rows = (await getInternships()).map((internship): Row => ({
    internship,
    tasks: role === "lecturer" ? internshipTasks(internship.facts, internship.duty) : [],
  }));
  const isFinished = ({ internship }: Row) => internship.facts.status === "finished";
  const waiting = rows.filter(({ tasks }) => tasks.length > 0);
  const groups = [
    { key: "running", rows: rows.filter((row) => row.tasks.length === 0 && !isFinished(row)) },
    { key: "finished", rows: rows.filter(isFinished) },
  ] as const;

  return (
    <div className="flex flex-col gap-8">
      {rows.length === 0 ? (
        <p className="max-w-[70ch] text-muted-foreground">{t(role === "lecturer" ? "emptyLecturer" : "emptyAdmin")}</p>
      ) : (
        <>
          {role === "lecturer" ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-bold">{t("waiting")}</h2>
              {waiting.length > 0 ? (
                <Internships label={t("waiting")} rows={waiting} role={role} />
              ) : (
                <p className="text-muted-foreground">{t("nothing")}</p>
              )}
            </section>
          ) : null}
          {groups.map((group) =>
            group.rows.length > 0 ? (
              <section key={group.key} className="flex flex-col gap-3">
                <h2 className="text-lg font-bold">{t(group.key)}</h2>
                <Internships label={t(group.key)} rows={group.rows} role={role} />
              </section>
            ) : null,
          )}
        </>
      )}
    </div>
  );
}

function Internships({ label, rows, role }: { label: string; rows: readonly Row[]; role: Role }) {
  const t = useTranslations("internship");
  const locale = useLocale();
  const hasTasks = rows.some(({ tasks }) => tasks.length > 0);
  const lines = (names: readonly string[], className = "block") =>
    names.map((name) => (
      <span key={name} className={className}>
        {name}
      </span>
    ));
  return (
    <DataTable
      label={label}
      rows={rows}
      rowKey={({ internship }) => internship.id}
      columns={[
        {
          key: "student",
          label: t("list.student"),
          isTitle: true,
          cell: ({ internship }) => (
            <Person name={internship.studentName} detail={internship.nim}>
              <Link
                href={`/${role}/internship/${internship.id}`}
                className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
              >
                {internship.studentName}
              </Link>
            </Person>
          ),
        },
        {
          key: "place",
          label: t("list.place"),
          cell: ({ internship }) => (
            <>
              {internship.place}
              <span className="block text-sm text-muted-foreground">{localized(internship.course, locale)}</span>
            </>
          ),
        },
        {
          key: "status",
          label: t("list.status"),
          cell: ({ internship }) => <StatusBadge status={`internship.${internship.facts.status}`} />,
        },
        ...(hasTasks
          ? [
              {
                key: "tasks",
                label: t("list.task"),
                cell: ({ tasks }: Row) =>
                  lines(
                    tasks.map((task) => t(`tasks.${task}`)),
                    "block font-medium",
                  ),
              },
            ]
          : []),
        role === "lecturer"
          ? {
              key: "duty",
              label: t("list.duty"),
              isExtra: true,
              cell: ({ internship: { duty } }: Row) =>
                lines(
                  [
                    ...(duty.isCoordinator ? [t("duties.coordinator")] : []),
                    ...(duty.isSupervisor ? [t("duties.supervisor")] : []),
                  ],
                  "block whitespace-nowrap",
                ),
            }
          : {
              key: "supervisor",
              label: t("details.supervisor"),
              isExtra: true,
              cell: ({ internship }: Row) => internship.supervisor ?? t("details.noSupervisor"),
            },
      ]}
    />
  );
}
