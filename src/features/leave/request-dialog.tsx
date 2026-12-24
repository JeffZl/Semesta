"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { closeWithPage } from "@/components/use-saving";
import { FileField } from "@/features/learning/file-field";
import { FormFooter } from "@/features/learning/form-footer";
import type { LearningError } from "@/features/learning/schemas";
import { uploadFile } from "@/features/learning/use-upload";

import { requestLeave } from "./actions";

const FILE_ERRORS: readonly LearningError[] = [
  "file_required",
  "file_type",
  "file_size",
  "upload_failed",
  "upload_missing",
  "upload_limit",
];

/** A reason and a letter. The lecturer of the class decides. */
export function RequestDialog({ sessionId, session }: { sessionId: string; session: string }) {
  const t = useTranslations("leave");
  const errors = useTranslations("errors.learning");
  const form = useTranslations("learning.form");
  const [isOpen, setIsOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<LearningError>();
  const [isPending, startTransition] = useTransition();
  const isFileError = error !== undefined && FILE_ERRORS.includes(error);
  const isReasonError = error === "reason_required";

  const send = (reason: string) =>
    startTransition(async () => {
      setError(undefined);
      if (!reason.trim()) return setError("reason_required");
      if (!file) return setError("file_required");
      const sent = await uploadFile(file, "leave-letters", sessionId);
      if (!sent.ok) return setError(sent.code);
      const result = await requestLeave({ sessionId, reason, uploadId: sent.uploadId });
      if (!result.ok) return setError(result.code);
      closeWithPage(() => setIsOpen(false));
    });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
        setFile(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" aria-label={t("askOne", { session })}>
          {t("ask")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={form("close")}>
        <DialogTitle>{t("askOne", { session })}</DialogTitle>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            send(String(new FormData(event.currentTarget).get("reason") ?? ""));
          }}
        >
          <FormField label={t("reason")} hint={t("after")} error={isReasonError ? errors("reason_required") : null}>
            {(field) => <Textarea {...field} name="reason" maxLength={1000} />}
          </FormField>
          <FileField
            label={t("letter")}
            types={t("letterHint")}
            accept=".pdf,.png,.jpg,.jpeg"
            error={isFileError ? errors(error) : null}
            onChange={setFile}
          />
          <FormFooter
            error={error && !isFileError && !isReasonError ? errors(error) : null}
            submit={t("send")}
            isBusy={isPending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
