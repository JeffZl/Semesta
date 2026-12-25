import { getFormatter, getTranslations } from "next-intl/server";

import type { ClassRole } from "@/features/learning/class-frame";
import { ConfirmButton } from "@/features/learning/confirm-button";
import type { Assignment } from "@/features/learning/queries";
import { RUBRIC_TOTAL, sumPoints } from "@/lib/academic/rubric";

import { saveRubric } from "./actions";
import { RubricDialog } from "./rubric-dialog";

/** How the work is scored. Students also see their own points once the scores are published. */
export async function RubricSection({ role, assignment }: { role: ClassRole; assignment: Assignment }) {
  const { rubric, submissions, scoresPublishedAt } = assignment;
  const isLocked = scoresPublishedAt !== null || submissions.some(({ score }) => score !== null);
  const canEdit = role === "lecturer" && !isLocked;
  if (rubric.length === 0 && !canEdit) return null;

  const t = await getTranslations("rubric");
  const format = await getFormatter();
  const own = role === "student" ? submissions[0] : undefined;
  const points = own?.points ?? null;
  const total = points ? sumPoints(rubric.map(({ id }) => points[id] ?? 0)) : null;

  return (
    <section className="flex max-w-200 flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t(rubric.length === 0 ? "none" : role === "lecturer" && isLocked ? "locked" : "hint")}
        </p>
      </div>
      {rubric.length > 0 ? (
        <ul className="divide-y rounded-md border bg-surface">
          {rubric.map((criterion) => (
            <li key={criterion.id} className="flex items-start justify-between gap-4 px-4 py-3">
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="font-medium">{criterion.title}</p>
                {criterion.description ? (
                  <p className="max-w-[70ch] text-sm whitespace-pre-line text-muted-foreground">
                    {criterion.description}
                  </p>
                ) : null}
              </div>
              <p className="shrink-0 font-medium tabular-nums">
                {points
                  ? t("given", { points: format.number(points[criterion.id] ?? 0), max: criterion.points })
                  : t("points", { points: criterion.points })}
              </p>
            </li>
          ))}
          <li className="flex items-center justify-between gap-4 px-4 py-3 font-bold tabular-nums">
            <span>{t("total")}</span>
            <span>
              {total === null
                ? t("points", { points: RUBRIC_TOTAL })
                : t("given", { points: format.number(total), max: RUBRIC_TOTAL })}
            </span>
          </li>
        </ul>
      ) : null}
      {total !== null && own && own.score !== null && own.score !== total ? (
        <p>{t("ownScore", { score: format.number(own.score) })}</p>
      ) : null}
      {canEdit ? (
        <div className="flex flex-wrap gap-3">
          <RubricDialog assignmentId={assignment.id} rubric={rubric} />
          {rubric.length > 0 ? (
            <ConfirmButton
              label={t("remove")}
              title={t("removeTitle")}
              body={t("removeBody")}
              confirm={t("remove")}
              action={saveRubric.bind(null, assignment.id, [])}
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
