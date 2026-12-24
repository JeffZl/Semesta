"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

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
import { closeWithPage } from "@/components/use-saving";

import type { LearningError, LearningResult } from "./schemas";

type Props = {
  /** The button on the page. Without visible text it is a bin with this name. */
  label: string;
  isIcon?: boolean;
  isDestructive?: boolean;
  title: string;
  body: string;
  confirm: string;
  action: () => Promise<LearningResult>;
  /** Where to go afterwards, when the page itself is gone. */
  doneHref?: string;
};

/** Asks first, then runs a server action and shows what went wrong. */
export function ConfirmButton({ label, isIcon, isDestructive = true, title, body, confirm, action, doneHref }: Props) {
  const t = useTranslations("learning.form");
  const errors = useTranslations("errors.learning");
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<LearningError>();
  const [isPending, startTransition] = useTransition();

  const run = () =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) return setError(result.code);
      closeWithPage(() => setIsOpen(false));
      if (doneHref) router.replace(doneHref);
    });

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
      }}
    >
      <AlertDialogTrigger asChild>
        {isIcon ? (
          <Button variant="outline" size="icon" aria-label={label}>
            <Trash2 aria-hidden />
          </Button>
        ) : (
          <Button variant={isDestructive ? "outline" : "default"}>{label}</Button>
        )}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle className="[overflow-wrap:anywhere]">{title}</AlertDialogTitle>
        <AlertDialogDescription>{body}</AlertDialogDescription>
        <p role="alert" className="text-sm text-destructive empty:hidden">
          {error ? errors(error) : null}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <Button variant={isDestructive ? "destructive" : "default"} disabled={isPending} onClick={run}>
            {confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
