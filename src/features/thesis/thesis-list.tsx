import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { lecturerTasks, needsSchedule } from "@/lib/academic/thesis";

import { getTheses, type Thesis } from "./queries";

type Row = { thesis: Thesis; tasks: string[] };

/** What waits for this lecturer or for the admins comes first, then every other thesis. */
export async function ThesisListPage({ role }: { role: "lecturer" | "admin" }) {
  const t = await getTranslations("thesis");
  const nav = await getTranslations("nav.items");
  const now = new Date();
  const rows = (await getTheses()).map((thesis): Row => ({
    thesis,
    tasks:
      role === "lecturer"
        ? lecturerTasks(thesis.facts, thesis.duty, now).map((task) => t(`tasks.${task}`))
        : needsSchedule(thesis.facts)
          ? [t(thesis.defense ? "tasks.schedule_again" : "tasks.schedule")]
          : [],
  }));
  const waiting = rows.filter(({ tasks }) => tasks.length > 0);
  const others = rows.filter(({ tasks }) => tasks.length === 0);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-xl font-bold">{nav("thesis.label")}</h1>
      {rows.length === 0 ? (
        <p className="max-w-[70ch] text-muted-foreground">
          {t(role === "lecturer" ? "list.emptyLecturer" : "list.emptyAdmin")}
        </p>
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t("list.waiting")}</h2>
            {waiting.length > 0 ? (
              <Theses label={t("list.waiting")} rows={waiting} role={role} />
            ) : (
              <p className="text-muted-foreground">{t("list.nothing")}</p>
            )}
          </section>
          {others.length > 0 ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-bold">{t("list.others")}</h2>
              <Theses label={t("list.others")} rows={others} role={role} />
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function Theses({ label, rows, role }: { label: string; rows: readonly Row[]; role: "lecturer" | "admin" }) {
  const t = useTranslations("thesis");
  const hasTasks = rows.some(({ tasks }) => tasks.length > 0);
  const duties = ({ duty, isExaminer }: Thesis) =>
    [
      duty.isCoordinator ? t("duties.coordinator") : null,
      duty.isSupervisor ? t("duties.supervisor") : null,
      isExaminer ? t("duties.examiner") : null,
    ].filter((name) => name !== null);
  return (
    <DataTable
      label={label}
      rows={rows}
      rowKey={({ thesis }) => thesis.id}
      columns={[
        {
          key: "student",
          label: t("list.student"),
          isTitle: true,
          cell: ({ thesis }) => (
            <Person name={thesis.studentName}>
              <Link
                href={`/${role}/thesis/${thesis.id}`}
                className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
              >
                {thesis.studentName}
              </Link>
            </Person>
          ),
        },
        { key: "title", label: t("list.title"), isExtra: true, cell: ({ thesis }) => thesis.title },
        {
          key: "status",
          label: t("list.status"),
          cell: ({ thesis }) => <StatusBadge status={`thesis.${thesis.facts.status}`} />,
        },
        ...(hasTasks
          ? [
              {
                key: "tasks",
                label: t("list.task"),
                cell: ({ tasks }: Row) =>
                  tasks.map((task) => (
                    <span key={task} className="block font-medium">
                      {task}
                    </span>
                  )),
              },
            ]
          : []),
        role === "lecturer"
          ? {
              key: "duty",
              label: t("list.duty"),
              cell: ({ thesis }: Row) =>
                duties(thesis).map((name) => (
                  <span key={name} className="block whitespace-nowrap">
                    {name}
                  </span>
                )),
            }
          : {
              key: "supervisors",
              label: t("list.supervisors"),
              cell: ({ thesis }: Row) =>
                thesis.supervisors.length > 0
                  ? thesis.supervisors.map(({ id, name }) => (
                      <span key={id} className="block">
                        {name}
                      </span>
                    ))
                  : t("list.noSupervisor"),
            },
      ]}
    />
  );
}
