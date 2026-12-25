import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { LinkSelect } from "@/components/link-select";
import { localized } from "@/i18n/localized";
import { evaluationState, HIGHEST_ANSWER, overallAverage } from "@/lib/academic/evaluation";

import { getEvaluationResults, type EvaluationResultRow } from "./queries";
import { EvaluationResult, ONE_DECIMAL } from "./result";

type Props = { role: "lecturer" | "admin"; semester: string | string[] | undefined };

/** What students said: a lecturer reads each own class, an admin starts from a table of all classes. */
export async function EvaluationResultsPage({ role, semester: wanted }: Props) {
  const t = await getTranslations("evaluations");
  const nav = await getTranslations("nav.items");
  const names = await getTranslations("semester");
  const learning = await getTranslations("learning");
  const locale = await getLocale();
  const all = await getEvaluationResults();
  const semesters = [...new Map(all.map((row) => [row.semesterId, row])).values()];
  const semesterId = semesters.find((row) => row.semesterId === wanted)?.semesterId ?? semesters[0]?.semesterId;
  const shown = all.filter((row) => row.semesterId === semesterId);
  const path = `/${role}/evaluations`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">{nav("evaluations.label")}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t("intro", { highest: HIGHEST_ANSWER })}</p>
      </div>
      {semesterId ? (
        <>
          <div className="md:max-w-xs">
            <LinkSelect
              label={t("semester")}
              value={semesterId}
              options={semesters.map((row) => ({
                value: row.semesterId,
                label: names("name", { term: names(`terms.${row.term}`), year: row.year }),
                href: `${path}?semester=${row.semesterId}`,
              }))}
            />
          </div>
          {role === "admin" ? (
            <ClassTable rows={shown} />
          ) : (
            shown.map((row) => (
              <section key={row.classId} className="flex flex-col gap-3">
                <div>
                  <h2 className="text-lg font-bold">{localized(row.course, locale)}</h2>
                  <p className="text-sm text-muted-foreground">
                    {learning("classLine", { code: row.code, section: row.section })}
                  </p>
                </div>
                <EvaluationResult result={row} />
              </section>
            ))
          )}
        </>
      ) : (
        <p className="max-w-[70ch] text-muted-foreground">{t("empty")}</p>
      )}
    </div>
  );
}

async function ClassTable({ rows }: { rows: EvaluationResultRow[] }) {
  const t = await getTranslations("evaluations");
  const nav = await getTranslations("nav.items");
  const admin = await getTranslations("admin");
  const locale = await getLocale();
  const format = await getFormatter();
  return (
    <DataTable
      label={nav("evaluations.label")}
      rows={rows}
      rowKey={(row) => row.classId}
      columns={[
        {
          key: "class",
          label: admin("columns.class"),
          isTitle: true,
          cell: (row) => (
            <Link
              href={`/admin/evaluations/${row.classId}`}
              className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
            >
              {admin("className", { course: localized(row.course, locale), section: row.section })}
            </Link>
          ),
        },
        { key: "lecturer", label: admin("columns.lecturer"), cell: (row) => row.lecturer },
        {
          key: "answers",
          label: t("answers"),
          isNumber: true,
          cell: (row) => t("answersCount", { responses: row.responses, students: row.students }),
        },
        {
          key: "average",
          label: t("average"),
          isNumber: true,
          cell: (row) => {
            const average = overallAverage(row.averages);
            const state = evaluationState(row);
            return average === null || state !== "shown" ? (
              <span className="text-muted-foreground">
                {t(state === "waiting_for_grades" ? "short.waiting_for_grades" : "short.too_few")}
              </span>
            ) : (
              <span className="font-bold">{format.number(average, ONE_DECIMAL)}</span>
            );
          },
        },
      ]}
    />
  );
}
