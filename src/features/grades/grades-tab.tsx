import { getFormatter, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import type { ClassRole } from "@/features/learning/class-frame";
import type { ClassSummary } from "@/features/learning/queries";
import { AppealNote } from "@/features/services/pages";
import { FULL_DATE } from "@/i18n/formats";

import { Gradebook } from "./gradebook";
import { getBook, getGrading, getOwnGrade } from "./queries";

const PARTS = ["assignment", "uts", "uas"] as const;

/** Final grades of one class: the lecturer enters them, admins reopen them, students see their own. */
export async function GradesTab({ role, found }: { role: Exclude<ClassRole, "assistant">; found: ClassSummary }) {
  const t = await getTranslations("grades.book");
  if (found.kind !== "regular") {
    return <p className="text-muted-foreground">{t(found.kind === "thesis" ? "thesis" : "internship")}</p>;
  }
  const grading = await getGrading(found.id);
  if (role === "student") return <OwnGrade classId={found.id} grading={grading} />;

  const rows = await getBook(found.id);
  if (rows.length === 0) return <p className="text-muted-foreground">{t("empty")}</p>;
  const uas = found.sessions.find(({ type }) => type === "uas");
  return (
    <Gradebook
      // Values typed on the page start again from the saved ones when grades are published or reopened.
      key={grading.publishedAt ?? "open"}
      role={role}
      classId={found.id}
      rows={rows}
      weights={grading.weights}
      publishedAt={grading.publishedAt}
      isEarly={uas !== undefined && new Date(uas.ends_at) > new Date()}
    />
  );
}

async function OwnGrade({ classId, grading }: { classId: string; grading: Awaited<ReturnType<typeof getGrading>> }) {
  const t = await getTranslations("grades.book");
  const format = await getFormatter();
  const grade = grading.publishedAt ? await getOwnGrade(classId) : null;
  return (
    <div className="flex flex-col gap-4">
      {grade?.letter && grading.publishedAt ? (
        <div>
          <p className="flex items-baseline gap-3 tabular-nums">
            <span className="text-xl font-bold">{grade.letter}</span>
            <span className="text-lg font-medium text-muted-foreground">{format.number(grade.final!)}</span>
          </p>
          <p className="text-muted-foreground">
            {t("publishedOn", { date: format.dateTime(new Date(grading.publishedAt), FULL_DATE) })}
          </p>
        </div>
      ) : (
        <p>{t("ownPending")}</p>
      )}
      <DataTable
        label={t("title")}
        rows={PARTS.map((part) => ({ part, score: grade?.scores[part] ?? null }))}
        rowKey={({ part }) => part}
        columns={[
          { key: "part", label: t("part"), isTitle: true, cell: ({ part }) => t(part) },
          {
            key: "weight",
            label: t("weight"),
            isNumber: true,
            cell: ({ part }) => format.number(grading.weights[part] / 100, { style: "percent" }),
          },
          ...(grade
            ? [
                {
                  key: "score",
                  label: t("score"),
                  isNumber: true,
                  cell: ({ score }: { score: number | null }) => (score === null ? null : format.number(score)),
                },
              ]
            : []),
        ]}
      />
      {grade ? <AppealNote classId={classId} /> : null}
    </div>
  );
}
