"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { closeWithPage } from "@/components/use-saving";
import { FormFooter } from "@/features/learning/form-footer";

type Failure<Code> = { code: Code; message?: string };

export type ActionDialogProps<Code extends string> = {
  /** The button on the page, and the button that saves. */
  label: string;
  submit?: string;
  title: string;
  /** For screen readers, when the page has several buttons with the same label. */
  name?: string;
  body?: string;
  variant?: "default" | "outline";
  errorText: (code: Code) => string;
  /** Codes that are shown next to a field. All others are shown above the buttons. */
  fieldCodes?: readonly NoInfer<Code>[];
  save: (form: FormData) => Promise<{ ok: true } | ({ ok: false } & Failure<Code>)>;
  /** Gets a function that returns the text of the error when it belongs to one of these codes. */
  children?: (error: (...codes: Code[]) => string | null) => React.ReactNode;
};

/** A button that opens a small form, and closes it when the page shows the change. */
export function ActionDialog<Code extends string>(props: ActionDialogProps<Code>) {
  const { label, submit = label, title, name, body, variant = "default" } = props;
  const { errorText, fieldCodes = [], save, children } = props;
  const form = useTranslations("learning.form");
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<Failure<Code>>();
  const [isPending, startTransition] = useTransition();
  const text = error ? (error.message ?? errorText(error.code)) : null;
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
