"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { submitAssignment } from "./actions";
import { FileField } from "./file-field";
import type { LearningError } from "./schemas";
import { uploadFile } from "./use-upload";

/** Hands in a file, or replaces the one from before. */
export function SubmitForm({ assignmentId, isReplacing }: { assignmentId: string; isReplacing: boolean }) {
  const t = useTranslations("learning");
  const errors = useTranslations("errors.learning");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<LearningError>();
  const [isPending, startTransition] = useTransition();
  // A new field after each file, so the old name disappears.
  const [round, setRound] = useState(0);

  const submit = () =>
    startTransition(async () => {
      setError(undefined);
      if (!file) return setError("file_required");
      const sent = await uploadFile(file, "submissions", assignmentId);
      if (!sent.ok) return setError(sent.code);
      const result = await submitAssignment({ assignmentId, uploadId: sent.uploadId });
      if (!result.ok) return setError(result.code);
      setFile(null);
      setRound((value) => value + 1);
    });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <FileField
        key={round}
        label={t("form.file")}
        error={error ? errors(error) : null}
        onChange={(chosen) => {
          setFile(chosen);
          setError(undefined);
        }}
      />
      <Button
        type="submit"
        variant={isReplacing ? "outline" : "default"}
        disabled={isPending}
        className="md:self-start"
      >
        {isPending ? t("form.uploading") : t(isReplacing ? "submission.replace" : "submission.submit")}
      </Button>
      <p role="status" className="text-sm font-medium empty:hidden">
        {round > 0 && !isPending && !error ? t("submission.done") : null}
      </p>
    </form>
  );
}
