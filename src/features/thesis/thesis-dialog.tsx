"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { closeWithPage } from "@/components/use-saving";
import { FormFooter } from "@/features/learning/form-footer";

import type { ThesisError, ThesisResult } from "./errors";

/** The text of the error when it belongs to one of these codes. */
export type FieldError = (...codes: ThesisError[]) => string | null;
type Failure = { code: ThesisError; message?: string };

type Props = {
  /** The button on the page, and the button that saves. */
  label: string;
  submit?: string;
  title: string;
  /** For screen readers, when the page has several buttons with the same label. */
  name?: string;
  body?: string;
  variant?: "default" | "outline";
  /** Codes that are shown next to a field. All others are shown above the buttons. */
  fieldCodes?: readonly ThesisError[];
  save: (form: FormData) => Promise<{ ok: true } | ({ ok: false } & Failure)>;
  children?: (error: FieldError) => React.ReactNode;
};

/** A button that opens a small form, and closes it when the page shows the change. */
export function ThesisDialog(props: Props) {
  const { label, submit = label, title, name, body, variant = "default", fieldCodes = [], save, children } = props;
  const errors = useTranslations("errors.thesis");
  const form = useTranslations("learning.form");
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<Failure>();
  const [isPending, startTransition] = useTransition();
  const text = error ? (error.message ?? errors(error.code)) : null;
  const isFieldError = error !== undefined && fieldCodes.includes(error.code);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button variant={variant} aria-label={name}>
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={form("close")}>
        <DialogTitle className="[overflow-wrap:anywhere]">{title}</DialogTitle>
        {body ? <p className="max-w-[70ch] text-muted-foreground">{body}</p> : null}
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            startTransition(async () => {
              const result = await save(values);
              if (!result.ok) return setError(result);
              closeWithPage(() => setIsOpen(false));
            });
          }}
        >
          {children?.((...codes) => (error && codes.includes(error.code) ? text : null))}
          <FormFooter error={isFieldError ? null : text} submit={submit} isBusy={isPending} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

type StepProps = Omit<Props, "fieldCodes" | "save" | "children"> & {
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
