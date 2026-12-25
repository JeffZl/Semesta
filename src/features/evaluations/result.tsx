import { getFormatter, getTranslations } from "next-intl/server";

import { ShareBar } from "@/features/analytics/bars";
import {
  EVALUATION_QUESTIONS,
  evaluationState,
  HIGHEST_ANSWER,
  MIN_EVALUATION_RESPONSES,
} from "@/lib/academic/evaluation";

import type { EvaluationResultRow } from "./queries";

export const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

/** Averages of one class, or why they are not shown yet. */
export async function EvaluationResult({ result }: { result: EvaluationResultRow }) {
  const t = await getTranslations("evaluations");
  const format = await getFormatter();
  const state = evaluationState(result);
  return (
    <div className="flex flex-col gap-3">
      <p>{t("answered", { responses: result.responses, students: result.students })}</p>
      {state === "shown" && result.averages ? (
        <dl className="divide-y rounded-md border bg-surface">
          {EVALUATION_QUESTIONS.map((question) => (
            <div
              key={question}
              className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between md:gap-6"
            >
              <dt>{t(`questions.${question}`)}</dt>
              <dd className="flex shrink-0 items-center gap-4">
                <ShareBar share={result.averages![question] / HIGHEST_ANSWER} />
                <span className="w-8 text-right font-bold tabular-nums">
                  {format.number(result.averages![question], ONE_DECIMAL)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="max-w-[70ch] text-muted-foreground">
          {state === "waiting_for_grades"
            ? t("hidden.waiting_for_grades")
            : t("hidden.too_few", { minimum: MIN_EVALUATION_RESPONSES })}
        </p>
      )}
    </div>
  );
}
