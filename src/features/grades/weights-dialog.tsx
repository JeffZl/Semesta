"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { closeWithPage } from "@/components/use-saving";
import { FormFooter } from "@/features/learning/form-footer";
import type { ScoreParts } from "@/lib/academic/grades";

import { saveWeights } from "./actions";
import type { GradeError } from "./errors";

const PARTS = ["assignment", "uts", "uas"] as const;

export function WeightsDialog({ classId, weights }: { classId: string; weights: ScoreParts<number> }) {
  const t = useTranslations("grades.book");
  const errors = useTranslations("errors.grades");
  const form = useTranslations("learning.form");
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState<ScoreParts<string> | null>(null);
  const [error, setError] = useState<GradeError>();
  const [isPending, startTransition] = useTransition();
  const values = typed ?? {
    assignment: String(weights.assignment),
    uts: String(weights.uts),
    uas: String(weights.uas),
  };
  const numbers = PARTS.map((part) => (/^\d{1,3}$/.test(values[part].trim()) ? Number(values[part]) : Number.NaN));
  const total = numbers.reduce((sum, value) => sum + (Number.isNaN(value) ? 0 : value), 0);

  const save = () =>
    startTransition(async () => {
      const [assignment, uts, uas] = numbers;
      const result = await saveWeights({ classId, assignment, uts, uas });
      if (!result.ok) return setError(result.code);
      closeWithPage(() => setIsOpen(false));
    });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setTyped(null);
        setError(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">{t("changeWeights")}</Button>
      </DialogTrigger>
      <DialogContent closeLabel={form("close")}>
        <DialogTitle>{t("weightsTitle")}</DialogTitle>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <div className="grid grid-cols-3 items-end gap-3">
            {PARTS.map((part) => (
              <FormField key={part} label={t(part)}>
                {(field) => (
                  <Input
                    {...field}
                    inputMode="numeric"
                    autoComplete="off"
                    value={values[part]}
                    onChange={(event) => {
                      setError(undefined);
                      setTyped({ ...values, [part]: event.target.value });
                    }}
                    className="tabular-nums"
                  />
                )}
              </FormField>
            ))}
          </div>
          <p role="status" className="text-sm text-muted-foreground tabular-nums">
            {t("weightTotal", { total })}
          </p>
          <FormFooter error={error ? errors(error) : null} submit={t("saveWeights")} isBusy={isPending} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
