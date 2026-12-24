"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { closeWithPage } from "@/components/use-saving";

import { reviewSubmission } from "./actions";
import { FormFooter } from "./form-footer";
import type { LearningError } from "./schemas";

type Props = { submissionId: string; name: string; score: number | null; feedback: string };

/** A score from 0 to 100 and feedback for one student. */
export function GradeDialog({ submissionId, name, score, feedback }: Props) {
  const t = useTranslations("learning");
  const errors = useTranslations("errors.learning");
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<LearningError>();
  const [isPending, startTransition] = useTransition();
  const isNew = score === null;
  const isScoreError = error === "invalid_score";

  const submit = (form: FormData) =>
    startTransition(async () => {
      const result = await reviewSubmission({
        submissionId,
        score: String(form.get("score") ?? ""),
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
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit(new FormData(event.currentTarget));
          }}
        >
          <FormField
            label={t("grading.score")}
            hint={t("grading.scoreHint")}
            error={isScoreError ? errors("invalid_score") : null}
          >
            {(field) => <Input name="score" inputMode="decimal" defaultValue={score ?? ""} {...field} />}
          </FormField>
          <FormField label={t("grading.feedback")}>
            {(field) => <Textarea name="feedback" maxLength={2000} defaultValue={feedback} {...field} />}
          </FormField>
          <FormFooter
            error={error && !isScoreError ? errors(error) : null}
            submit={t("grading.save")}
            isBusy={isPending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
