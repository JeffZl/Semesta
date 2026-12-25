"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { RUBRIC_TOTAL, rubricScore, type Criterion } from "@/lib/academic/rubric";

type Props = {
  rubric: readonly Criterion[];
  points: Readonly<Record<string, number>> | null;
  error: string | null;
};

const fieldName = (id: string) => `points-${id}`;
/** The typed points of every criterion. */
export const readPoints = (form: FormData, rubric: readonly Criterion[]) =>
  Object.fromEntries(rubric.map(({ id }) => [id, String(form.get(fieldName(id)) ?? "")]));

/** One field for each criterion, and their sum while typing. */
export function PointsFields({ rubric, points, error }: Props) {
  const t = useTranslations("rubric");
  const format = useFormatter();
  const note = useId();
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(rubric.map(({ id }) => [id, points?.[id] === undefined ? "" : format.number(points[id])])),
  );
  const { score } = rubricScore(rubric, typed);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="pb-3 text-sm font-medium">{t("title")}</legend>
      {rubric.map((criterion) => (
        <label key={criterion.id} className="flex items-start justify-between gap-4">
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {criterion.title}
            {criterion.description ? (
              <span className="block text-sm text-muted-foreground">{criterion.description}</span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-2 tabular-nums">
            <Input
              name={fieldName(criterion.id)}
              inputMode="decimal"
              value={typed[criterion.id] ?? ""}
              onChange={(event) => setTyped({ ...typed, [criterion.id]: event.target.value })}
              aria-invalid={Boolean(error)}
              aria-describedby={note}
              className="w-20 text-right"
            />
            <span className="w-14 text-sm text-muted-foreground">{t("max", { points: criterion.points })}</span>
          </span>
        </label>
      ))}
      <p id={note} className="text-sm text-destructive empty:hidden">
        {error}
      </p>
      <p role="status" className="flex justify-between gap-4 border-t pt-3 font-bold tabular-nums">
        <span>{t("score")}</span>
        <span>{t("given", { points: format.number(score), max: RUBRIC_TOTAL })}</span>
      </p>
    </fieldset>
  );
}
