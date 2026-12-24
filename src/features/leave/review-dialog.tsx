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
import type { LearningError } from "@/features/learning/schemas";

import { reviewLeave } from "./actions";

type Props = { requestId: string; name: string; line: string; decision: "approved" | "rejected" };

export function ReviewDialog({ requestId, name, line, decision }: Props) {
  const t = useTranslations("leave");
  const errors = useTranslations("errors.learning");
  const isApproval = decision === "approved";
  const action = isApproval ? "approve" : "reject";
  const [isOpen, setIsOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<LearningError>();
  const [isPending, startTransition] = useTransition();
  const isNoteError = error === "note_required" || error === "too_long";

  const confirm = () =>
    startTransition(async () => {
      const result = await reviewLeave({ requestId, decision, note });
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
        <Button variant={isApproval ? "default" : "outline"} aria-label={t(`${action}One`, { name })}>
          {t(action)}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{t(`${action}One`, { name })}</AlertDialogTitle>
        <AlertDialogDescription>{line}</AlertDialogDescription>
        <FormField
          label={t("noteLabel")}
          hint={isApproval ? t("noteOptional") : undefined}
          error={isNoteError ? errors(error) : null}
        >
          {(field) => (
            <Textarea {...field} value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} />
          )}
        </FormField>
        <p role="alert" className="text-sm text-destructive empty:hidden">
          {error && !isNoteError ? errors(error) : null}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <Button variant={isApproval ? "default" : "destructive"} disabled={isPending} onClick={confirm}>
            {t(action)}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
