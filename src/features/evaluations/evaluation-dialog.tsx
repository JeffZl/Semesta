"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";
import { ScaleField } from "@/components/scale-field";
import { EVALUATION_QUESTIONS, HIGHEST_ANSWER } from "@/lib/academic/evaluation";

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
          <ScaleField
            key={question}
            name={question}
            label={t(`questions.${question}`)}
            lowest={t("scale.1", { value: 1 })}
            highest={t(`scale.${HIGHEST_ANSWER}`, { value: HIGHEST_ANSWER })}
          />
        ))
      }
    </ActionDialog>
  );
}
