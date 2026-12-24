"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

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

type Props<Code extends string> = {
  label: string;
  hint?: string;
  variant?: "default" | "outline";
  /** Asks first, for changes to many people. */
  confirm?: { title: string; body: string };
  action: () => Promise<{ ok: true; count: number } | { ok: false; code: Code }>;
  resultText: (count: number) => string;
  errorText: (code: Code) => string;
};

/** A button for something that happens to many people at once. Says afterwards how many it was. */
export function CountAction<Code extends string>(props: Props<Code>) {
  const { label, hint, variant = "default", confirm, action, resultText, errorText } = props;
  const form = useTranslations("learning.form");
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState<{ isError: boolean; text: string }>();
  const [isPending, startTransition] = useTransition();

  const run = () =>
    startTransition(async () => {
      const result = await action();
      setMessage(
        result.ok
          ? { isError: false, text: resultText(result.count) }
          : { isError: true, text: errorText(result.code) },
      );
      setIsOpen(false);
    });

  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      {confirm ? (
        <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
          <AlertDialogTrigger asChild>
            <Button variant={variant}>{label}</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm.body}</AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel>{form("cancel")}</AlertDialogCancel>
              <Button disabled={isPending} onClick={run}>
                {label}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <Button variant={variant} disabled={isPending} onClick={run}>
          {label}
        </Button>
      )}
      {hint ? <p className="max-w-[70ch] text-sm text-muted-foreground">{hint}</p> : null}
      <p role="status" className="font-medium empty:hidden">
        {message && !message.isError ? message.text : null}
      </p>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {message?.isError ? message.text : null}
      </p>
    </div>
  );
}
