"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import type { LearningError } from "@/features/learning/schemas";
import { LONGEST_JOURNAL, LONGEST_JOURNAL_NOTE } from "@/lib/academic/journal";

import { saveJournal } from "./actions";

type Props = {
  sessionId: string;
  /** What is saved now, or the topic of the RPS to start from. */
  taught: string;
  note: string;
  isNew: boolean;
};

export function JournalDialog({ sessionId, taught, note, isNew }: Props) {
  const t = useTranslations("journal");
  const errors = useTranslations("errors.learning");
  const text = (form: FormData, name: string) => String(form.get(name) ?? "");
  return (
    <ActionDialog<LearningError>
      label={t(isNew ? "write" : "edit")}
      title={t(isNew ? "write" : "edit")}
      submit={t("save")}
      variant={isNew ? "default" : "outline"}
      errorText={errors}
      fieldCodes={["body_required"]}
      save={(form) => saveJournal({ sessionId, taught: text(form, "taught"), note: text(form, "note") })}
    >
      {(error) => (
        <>
          <FormField label={t("taught")} hint={t("taughtHint")} error={error("body_required")}>
            {(field) => (
              <Textarea {...field} name="taught" rows={5} maxLength={LONGEST_JOURNAL} defaultValue={taught} />
            )}
          </FormField>
          <FormField label={t("note")} hint={t("noteHint")}>
            {(field) => <Textarea {...field} name="note" maxLength={LONGEST_JOURNAL_NOTE} defaultValue={note} />}
          </FormField>
        </>
      )}
    </ActionDialog>
  );
}
