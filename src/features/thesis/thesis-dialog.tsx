"use client";

import { useTranslations } from "next-intl";

import { ActionDialog, type ActionDialogProps } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";

import type { ThesisError, ThesisResult } from "./errors";

/** The text of the error when it belongs to one of these codes. */
export type FieldError = (...codes: ThesisError[]) => string | null;

/** The shared dialog with the error texts of the thesis. */
export function ThesisDialog(props: Omit<ActionDialogProps<ThesisError>, "errorText">) {
  const errors = useTranslations("errors.thesis");
  return <ActionDialog {...props} errorText={errors} />;
}

type StepProps = Omit<ActionDialogProps<ThesisError>, "errorText" | "fieldCodes" | "save" | "children"> & {
  note?: { label: string; hint?: string };
  action: (note: string) => Promise<ThesisResult>;
};

/** One decision, with or without a note. */
export function StepDialog({ note, action, ...props }: StepProps) {
  return (
    <ThesisDialog {...props} fieldCodes={["note_required"]} save={(form) => action(String(form.get("note") ?? ""))}>
      {(error) =>
        note ? (
          <FormField label={note.label} hint={note.hint} error={error("note_required")}>
            {(field) => <Textarea {...field} name="note" maxLength={1000} />}
          </FormField>
        ) : null
      }
    </ThesisDialog>
  );
}
