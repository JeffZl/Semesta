"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { LearningError } from "@/features/learning/schemas";
import { PointsFields, readPoints } from "@/features/rubrics/points-fields";
import type { Criterion } from "@/lib/academic/rubric";

import { reviewGroup } from "./actions";

type Props = {
  group: { id: string; number: number };
  score: number | null;
  feedback: string;
  rubric: readonly Criterion[];
  points: Readonly<Record<string, number>> | null;
  /** Everyone in the group, with their own score when it differs. */
  members: readonly { id: string; name: string; exception: number | null }[];
  /** For an assistant, whose score waits for the lecturer. */
  isDraft?: boolean;
};

/** One score and feedback for a group, and other scores for some of its members. */
export function GroupGradeDialog({ group, score, feedback, rubric, points, members, isDraft }: Props) {
  const t = useTranslations("groups.board");
  const grading = useTranslations("learning.grading");
  const errors = useTranslations("errors.learning");
  const isNew = score === null;
  const hasRubric = rubric.length > 0;
  const title = t(isNew ? "grade" : "change", { number: group.number });

  return (
    <ActionDialog<LearningError>
      label={grading(isNew ? "grade" : "change")}
      name={title}
      title={title}
      body={isDraft ? grading("draftHint") : undefined}
      submit={grading("save")}
      variant={isNew ? "default" : "outline"}
      errorText={(code) => errors(code)}
      fieldCodes={hasRubric ? ["invalid_points"] : []}
      save={(form) => {
        const text = (name: string) => String(form.get(name) ?? "").trim();
        const scores = members.map(({ id }) => [id, text(`score-${id}`)] as const).filter(([, value]) => value !== "");
        return reviewGroup({
          groupId: group.id,
          score: hasRubric ? null : text("score"),
          points: hasRubric ? readPoints(form, rubric) : null,
          feedback: text("feedback"),
          scores: Object.fromEntries(scores),
        });
      }}
    >
      {(error) => (
        <>
          {hasRubric ? (
            <PointsFields rubric={rubric} points={points} error={error("invalid_points")} />
          ) : (
            <FormField label={t("score")} hint={grading("scoreHint")}>
              {(field) => <Input name="score" inputMode="decimal" defaultValue={score ?? ""} {...field} />}
            </FormField>
          )}
          <FormField label={grading("feedback")}>
            {(field) => <Textarea name="feedback" maxLength={2000} defaultValue={feedback} {...field} />}
          </FormField>
          <fieldset className="flex flex-col gap-3 border-t pt-4">
            <legend className="sr-only">{t("exceptions")}</legend>
            <div>
              <p aria-hidden className="font-medium">
                {t("exceptions")}
              </p>
              <p className="text-sm text-muted-foreground">{t("exceptionsHint")}</p>
            </div>
            {members.map(({ id, name, exception }) => (
              <label key={id} className="flex items-center justify-between gap-4">
                <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
                <Input
                  name={`score-${id}`}
                  inputMode="decimal"
                  defaultValue={exception ?? ""}
                  className="w-24 shrink-0 text-right tabular-nums"
                />
              </label>
            ))}
          </fieldset>
        </>
      )}
    </ActionDialog>
  );
}
