"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { messageStudent } from "@/features/grades/actions";
import type { GradeError } from "@/features/grades/errors";
import { FormFooter } from "@/features/learning/form-footer";

/** A short message that lands in the student's notifications. */
export function MessageDialog({ classId, studentId, name }: { classId: string; studentId: string; name: string }) {
  const t = useTranslations("analytics");
  const errors = useTranslations("errors.grades");
  const form = useTranslations("learning.form");
  const [isOpen, setIsOpen] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [error, setError] = useState<GradeError>();
  const [isPending, startTransition] = useTransition();
  const isNoteError = error === "note_required";

  const send = (data: FormData) =>
    startTransition(async () => {
      const result = await messageStudent({ classId, studentId, note: String(data.get("note") ?? "") });
      if (!result.ok) return setError(result.code);
      setIsSent(true);
      setIsOpen(false);
    });

  if (isSent) {
    return (
      <p role="status" className="flex min-h-11 items-center text-sm text-muted-foreground">
        {t("sent")}
      </p>
    );
  }
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" aria-label={t("sendTo", { name })}>
          {t("send")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={form("close")}>
        <DialogTitle>{t("sendTo", { name })}</DialogTitle>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            send(new FormData(event.currentTarget));
          }}
        >
          <FormField label={t("message")} hint={t("messageHint")} error={isNoteError ? errors("note_required") : null}>
            {(field) => <Textarea name="note" maxLength={300} defaultValue={t("messageDefault")} {...field} />}
          </FormField>
          <FormFooter error={error && !isNoteError ? errors(error) : null} submit={t("send")} isBusy={isPending} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
