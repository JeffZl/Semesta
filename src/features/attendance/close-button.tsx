"use client";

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

import { closeAttendance } from "./actions";
import type { AttendanceError } from "./errors";

type Props = { sessionId: string; remaining: number; label?: string };

/** Asks first, because everyone without a status becomes absent. */
export function CloseButton({ sessionId, remaining, label }: Props) {
  const t = useTranslations("attendance");
  const errors = useTranslations("errors.attendance");
  const cancel = useTranslations("leave");
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<AttendanceError>();
  const [isPending, startTransition] = useTransition();
  const text = label ?? t("close");

  const confirm = () =>
    startTransition(async () => {
      const result = await closeAttendance(sessionId);
      if (!result.ok) return setError(result.code);
      closeWithPage(() => setIsOpen(false));
    });

  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogTrigger asChild>
        <Button className="self-start">{text}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{label ? text : t("closeTitle")}</AlertDialogTitle>
        <AlertDialogDescription>{t("closeBody", { count: remaining })}</AlertDialogDescription>
        <p role="alert" className="text-sm text-destructive empty:hidden">
          {error ? errors(error) : null}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancel("cancel")}</AlertDialogCancel>
          <Button disabled={isPending} onClick={confirm}>
            {text}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
