"use client";

import { useTranslations } from "next-intl";

import { ActionDialog, type ActionDialogProps } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";

import type { InternshipError, InternshipResult } from "./errors";

/** The shared dialog with the error texts of internships. */
export function InternshipDialog(props: Omit<ActionDialogProps<InternshipError>, "errorText">) {
  const errors = useTranslations("errors.internship");
  return <ActionDialog {...props} errorText={errors} />;
}

type NoteProps = Pick<ActionDialogProps<InternshipError>, "label" | "name" | "body" | "variant"> & {
  hint?: string;
  action: (note: string) => Promise<InternshipResult>;
};

/** One decision with a note that the student reads. */
export function NoteDialog({ label, hint, action, ...props }: NoteProps) {
  const t = useTranslations("internship");
  return (
    <InternshipDialog
      {...props}
      label={label}
      title={label}
      fieldCodes={["note_required"]}
      save={(form) => action(String(form.get("note") ?? ""))}
    >
      {(error) => (
        <FormField label={t("noteForStudent")} hint={hint} error={error("note_required")}>
          {(field) => <Textarea {...field} name="note" maxLength={1000} />}
        </FormField>
      )}
    </InternshipDialog>
  );
}
