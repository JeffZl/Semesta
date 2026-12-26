"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { closeWithPage } from "@/components/use-saving";
import { PointsFields, readPoints } from "@/features/rubrics/points-fields";
import type { Criterion } from "@/lib/academic/rubric";

import { reviewSubmission } from "./actions";
import { FormFooter } from "./form-footer";
import type { LearningError } from "./schemas";

type Props = {
  submissionId: string;
  name: string;
  score: number | null;
  feedback: string;
  rubric: readonly Criterion[];
  points: Readonly<Record<string, number>> | null;
  /** For an assistant, whose score waits for the lecturer. */
  isDraft?: boolean;
};

/** A score from 0 to 100, or points for each criterion, and feedback for one student. */
export function GradeDialog({ submissionId, name, score, feedback, rubric, points, isDraft }: Props) {
  const t = useTranslations("learning");
  const errors = useTranslations("errors.learning");
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<LearningError>();
  const [isPending, startTransition] = useTransition();
  const isNew = score === null;
  const hasRubric = rubric.length > 0;
  const isFieldError = error === (hasRubric ? "invalid_points" : "invalid_score");
  const fieldError = error && isFieldError ? errors(error) : null;

  const submit = (form: FormData) =>
    startTransition(async () => {
      const result = await reviewSubmission({
        submissionId,
        score: hasRubric ? null : String(form.get("score") ?? ""),
        points: hasRubric ? readPoints(form, rubric) : null,
        feedback: String(form.get("feedback") ?? ""),
      });
      if (!result.ok) return setError(result.code);
      closeWithPage(() => setIsOpen(false));
    });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={isNew ? "default" : "outline"}
          aria-label={t(isNew ? "grading.gradeOne" : "grading.changeOne", { name })}
        >
          {t(isNew ? "grading.grade" : "grading.change")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t("form.close")}>
        <DialogTitle>{t(isNew ? "grading.gradeOne" : "grading.changeOne", { name })}</DialogTitle>
        {isDraft ? <p className="text-muted-foreground">{t("grading.draftHint")}</p> : null}
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit(new FormData(event.currentTarget));
          }}
        >
          {hasRubric ? (
            <PointsFields rubric={rubric} points={points} error={fieldError} />
          ) : (
            <FormField label={t("grading.score")} hint={t("grading.scoreHint")} error={fieldError}>
              {(field) => <Input name="score" inputMode="decimal" defaultValue={score ?? ""} {...field} />}
            </FormField>
          )}
          <FormField label={t("grading.feedback")}>
            {(field) => <Textarea name="feedback" maxLength={2000} defaultValue={feedback} {...field} />}
          </FormField>
          <FormFooter
            error={error && !isFieldError ? errors(error) : null}
            submit={t("grading.save")}
            isBusy={isPending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
