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
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { closeWithPage } from "@/components/use-saving";

import { publishGrades, reopenGrades } from "./actions";
import type { GradeError, GradeResult } from "./errors";

type Props = {
  label: string;
  title: string;
  body: string;
  warning?: string | null;
  variant: "default" | "outline";
  isDisabled?: boolean;
  /** Asks for a reason, which the action then gets. */
  needsReason?: boolean;
  action: (reason: string) => Promise<GradeResult>;
};

function Confirm({ label, title, body, warning, variant, isDisabled, needsReason, action }: Props) {
  const t = useTranslations("grades.book");
  const errors = useTranslations("errors.grades");
  const cancel = useTranslations("learning.form");
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<GradeError>();
  const [isPending, startTransition] = useTransition();
  const isReasonError = error === "reason_required";

  const confirm = () =>
    startTransition(async () => {
      const result = await action(reason);
      if (!result.ok) return setError(result.code);
      closeWithPage(() => setIsOpen(false));
    });

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
        setReason("");
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant={variant} disabled={isDisabled}>
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{body}</AlertDialogDescription>
        {warning ? <p className="font-medium text-late">{warning}</p> : null}
        {needsReason ? (
          <FormField label={t("reason")} error={isReasonError ? errors("reason_required") : null}>
            {(field) => (
              <Input {...field} value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
            )}
          </FormField>
        ) : null}
        <p role="alert" className="text-sm text-destructive empty:hidden">
          {error && !isReasonError ? errors(error) : null}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancel("cancel")}</AlertDialogCancel>
          <Button disabled={isPending} onClick={confirm}>
            {label}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function PublishButton(props: { classId: string; isDisabled: boolean; isEarly: boolean }) {
  const t = useTranslations("grades.book");
  return (
    <Confirm
      label={t("publish")}
      title={t("publishTitle")}
      body={t("publishBody")}
      warning={props.isEarly ? t("early") : null}
      variant="default"
      isDisabled={props.isDisabled}
      action={() => publishGrades(props.classId)}
    />
  );
}

export function ReopenButton({ classId }: { classId: string }) {
  const t = useTranslations("grades.book");
  return (
    <Confirm
      label={t("reopen")}
      title={t("reopen")}
      body={t("reopenBody")}
      variant="outline"
      needsReason
      action={(reason) => reopenGrades({ classId, reason })}
    />
  );
}
