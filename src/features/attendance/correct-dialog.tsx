"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { closeWithPage } from "@/components/use-saving";
import { FormFooter } from "@/features/learning/form-footer";
import type { AttendanceStatus } from "@/lib/academic/session-strip";

import { correctAttendance } from "./actions";
import type { AttendanceError } from "./errors";

const CHOICES = ["present", "late", "excused", "absent"] as const;

type Props = {
  sessionId: string;
  studentId: string;
  name: string;
  status: AttendanceStatus | null;
  needsReason: boolean;
  onSaved: () => void;
};

/** Sets a status by hand. Every correction is logged. */
export function CorrectDialog({ sessionId, studentId, name, status, needsReason, onSaved }: Props) {
  const t = useTranslations("attendance");
  const strip = useTranslations("sessionStrip.state");
  const errors = useTranslations("errors.attendance");
  const close = useTranslations("learning.form");
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<AttendanceError>();
  const [isPending, startTransition] = useTransition();
  const isReasonError = error === "reason_required";

  const save = (form: FormData) =>
    startTransition(async () => {
      const result = await correctAttendance({
        sessionId,
        studentId,
        status: form.get("status"),
        reason: String(form.get("reason") ?? ""),
      });
      if (!result.ok) return setError(result.code);
      onSaved();
      closeWithPage(() => setIsOpen(false));
    });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" aria-label={t("correct.one", { name })}>
          {t("correct.button")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={close("close")}>
        <DialogTitle>{t("correct.one", { name })}</DialogTitle>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save(new FormData(event.currentTarget));
          }}
        >
          <FormField label={t("status")}>
            {(field) => (
              <Select {...field} name="status" defaultValue={status ?? "present"}>
                {CHOICES.map((value) => (
                  <option key={value} value={value}>
                    {strip(value)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField
            label={t("correct.reason")}
            hint={t(needsReason ? "correct.required" : "correct.optional")}
            error={isReasonError ? errors("reason_required") : null}
          >
            {(field) => <Input {...field} name="reason" maxLength={300} autoComplete="off" />}
          </FormField>
          <FormFooter
            error={error && !isReasonError ? errors(error) : null}
            submit={t("correct.save")}
            isBusy={isPending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
