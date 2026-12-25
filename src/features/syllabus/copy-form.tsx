"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Select } from "@/components/ui/select";
import type { LearningError } from "@/features/learning/schemas";

import { copySyllabus } from "./actions";

type Props = { classId: string; sources: readonly { classId: string; label: string }[] };

/** Starts from the RPS of another class of the same course. */
export function CopyForm({ classId, sources }: Props) {
  const t = useTranslations("syllabus");
  const errors = useTranslations("errors.learning");
  const [error, setError] = useState<LearningError>();
  const [isPending, startTransition] = useTransition();
  return (
    <form
      className="flex max-w-160 flex-col gap-3 rounded-md border bg-surface p-4 md:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const from = String(new FormData(event.currentTarget).get("from") ?? "");
        startTransition(async () => {
          const result = await copySyllabus(classId, from);
          setError(result.ok ? undefined : result.code);
        });
      }}
    >
      <FormField label={t("copyFrom")} hint={t("copyHint")} error={error ? errors(error) : null}>
        {(field) => (
          <Select name="from" {...field}>
            {sources.map((source) => (
              <option key={source.classId} value={source.classId}>
                {source.label}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <Button type="submit" variant="outline" disabled={isPending} className="self-start">
        {t("copy")}
      </Button>
    </form>
  );
}
