"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { closeWithPage } from "@/components/use-saving";

import { reviewKrs } from "./actions";
import type { KrsError } from "./schemas";

/** Approve, or reject with a note. For the student's advisor. */
export function ReviewForm({ krsId, name }: { krsId: string; name: string }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row">
      <Decision krsId={krsId} name={name} decision="approved" />
      <Decision krsId={krsId} name={name} decision="rejected" />
    </div>
  );
}

function Decision({ krsId, name, decision }: { krsId: string; name: string; decision: "approved" | "rejected" }) {
  const t = useTranslations("krs.review");
  const krs = useTranslations("krs");
  const errors = useTranslations("errors.krs");
  const isApproval = decision === "approved";
  const action = isApproval ? "approve" : "reject";
  const [isOpen, setIsOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<KrsError>();
  const [isPending, startTransition] = useTransition();

  const confirm = () =>
    startTransition(async () => {
      const result = await reviewKrs({ krsId, decision, note: isApproval ? "" : note });
      if (!result.ok) return setError(result.code);
      closeWithPage(() => setIsOpen(false));
    });

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant={isApproval ? "default" : "outline"}>{t(action)}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{t(`${action}Title`, { name })}</AlertDialogTitle>
        <AlertDialogDescription>{t(`${action}Body`)}</AlertDialogDescription>
        {isApproval ? (
          <p role="alert" className="text-sm text-destructive empty:hidden">
            {error ? errors(error) : null}
          </p>
        ) : (
          <FormField label={t("note")} hint={t("noteHint")} error={error ? errors(error) : null}>
            {(control) => (
              <Textarea {...control} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
            )}
          </FormField>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{krs("back")}</AlertDialogCancel>
          <Button variant={isApproval ? "default" : "destructive"} disabled={isPending} onClick={confirm}>
            {t(action)}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
