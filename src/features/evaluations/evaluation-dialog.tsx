"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";
import { EVALUATION_QUESTIONS, EVALUATION_SCALE, HIGHEST_ANSWER } from "@/lib/academic/evaluation";

import { submitEvaluation } from "./actions";
import type { EvaluationError } from "./errors";

/** Five statements about a class, each answered on a scale of 1 to 5. */
export function EvaluationDialog({ classId, course }: { classId: string; course: string }) {
  const t = useTranslations("evaluations");
  const errors = useTranslations("errors.evaluations");
  return (
    <ActionDialog<EvaluationError>
      label={t("fill")}
      name={t("fillOne", { course })}
      submit={t("send")}
      title={course}
      body={t("scaleHint")}
      errorText={errors}
      save={(form) => submitEvaluation({ classId, ...Object.fromEntries(form) })}
    >
      {() =>
        EVALUATION_QUESTIONS.map((question) => (
          <fieldset key={question} className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 font-medium">{t(`questions.${question}`)}</legend>
            <div className="grid max-w-80 grid-cols-5 rounded-md border bg-surface">
              {EVALUATION_SCALE.map((value) => (
                <label
                  key={value}
                  className="relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md text-muted-foreground tabular-nums transition-colors duration-150 hover:text-foreground has-checked:bg-primary has-checked:font-medium has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
                >
                  <input
                    type="radio"
                    name={question}
                    value={value}
                    aria-label={
                      value === 1 || value === HIGHEST_ANSWER ? t(`scale.${value}`, { value }) : String(value)
                    }
                    className="absolute inset-0 cursor-pointer appearance-none rounded-md outline-none"
                  />
                  {value}
                </label>
              ))}
            </div>
          </fieldset>
        ))
      }
    </ActionDialog>
  );
}
