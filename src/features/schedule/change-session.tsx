"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";

import { SegmentedControl } from "@/components/segmented-control";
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
import { Textarea } from "@/components/ui/textarea";
import { closeWithPage } from "@/components/use-saving";
import { jakartaDate, jakartaMinutes } from "@/lib/academic/dates";

import { cancelSession, rescheduleSession } from "./actions";
import { rescheduleSchema, toChangeError, type ChangeError, type RescheduleInput } from "./change-schemas";
import type { ScheduleEntry } from "./types";

const MODES = ["onsite", "online"] as const;

const clock = (moment: string) => {
  const minutes = jakartaMinutes(new Date(moment));
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

/** Moves or cancels one session. For the lecturer of the class and admins. */
export function ChangeSession({ entry }: { entry: ScheduleEntry }) {
  const t = useTranslations("schedule.change");
  const [done, setDone] = useState<"moved" | "cancelled">();
  const [isMoving, setIsMoving] = useState(false);

  return (
    <section className="flex flex-col gap-4 border-t pt-6">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <p role="status" className="empty:hidden">
        {done ? t(`${done}Done`) : null}
      </p>
      {isMoving ? (
        <RescheduleForm
          entry={entry}
          onClose={(saved) => {
            setIsMoving(false);
            if (saved) setDone("moved");
          }}
        />
      ) : (
        <div className="flex flex-col gap-3 md:flex-row">
          <Button
            onClick={() => {
              setDone(undefined);
              setIsMoving(true);
            }}
          >
            {t("move")}
          </Button>
          {entry.isCancelled ? null : <CancelDialog sessionId={entry.id} onDone={() => setDone("cancelled")} />}
        </div>
      )}
    </section>
  );
}

function RescheduleForm({ entry, onClose }: { entry: ScheduleEntry; onClose: (saved: boolean) => void }) {
  const t = useTranslations("schedule.change");
  const errors = useTranslations("errors.schedule");
  const {
    register,
    control,
    setValue,
    handleSubmit,
    setError,
    formState: { errors: fieldErrors, isSubmitting },
  } = useForm<RescheduleInput>({
    resolver: zodResolver(rescheduleSchema),
    defaultValues: {
      sessionId: entry.id,
      date: jakartaDate(new Date(entry.startsAt)),
      startTime: clock(entry.startsAt),
      endTime: clock(entry.endsAt),
      mode: entry.mode,
      room: entry.room ?? "",
      meetingUrl: entry.meetingUrl ?? "",
      reason: "",
    },
  });
  const mode = useWatch({ control, name: "mode" });
  const text = (field: keyof RescheduleInput) => {
    const message = fieldErrors[field]?.message;
    return message ? errors(toChangeError(message)) : null;
  };

  const submit = handleSubmit(async (values) => {
    const result = await rescheduleSession(values);
    if (result.ok) return onClose(true);
    const field = ({ room_busy: "room", lecturer_busy: "startTime", invalid_time: "date" } as const)[
      result.code as string
    ];
    setError(field ?? "root", { message: result.code });
  });

  return (
    <form onSubmit={submit} noValidate className="flex max-w-160 flex-col gap-4">
      <FormField label={t("date")} error={text("date")}>
        {(control) => <Input type="date" {...control} {...register("date")} />}
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField label={t("startTime")} error={text("startTime")}>
          {(control) => <Input type="time" {...control} {...register("startTime")} />}
        </FormField>
        <FormField label={t("endTime")} error={text("endTime")}>
          {(control) => <Input type="time" {...control} {...register("endTime")} />}
        </FormField>
      </div>
      <SegmentedControl
        label={t("mode")}
        options={MODES.map((value) => ({ value, label: t(value) }))}
        value={mode}
        onChange={(value) => setValue("mode", value)}
      />
      {mode === "onsite" ? (
        <FormField label={t("room")} error={text("room")}>
          {(control) => <Input {...control} {...register("room")} />}
        </FormField>
      ) : (
        <FormField label={t("meetingUrl")} error={text("meetingUrl")} hint={t("meetingUrlHint")}>
          {(control) => <Input type="url" inputMode="url" {...control} {...register("meetingUrl")} />}
        </FormField>
      )}
      <FormField label={t("reason")} error={text("reason")} hint={t("reasonHint")}>
        {(control) => <Textarea {...control} {...register("reason")} />}
      </FormField>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {fieldErrors.root?.message ? errors(toChangeError(fieldErrors.root.message)) : null}
      </p>
      <div className="flex flex-col-reverse gap-3 md:flex-row">
        <Button type="button" variant="outline" onClick={() => onClose(false)}>
          {t("back")}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

function CancelDialog({ sessionId, onDone }: { sessionId: string; onDone: () => void }) {
  const t = useTranslations("schedule.change");
  const errors = useTranslations("errors.schedule");
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<ChangeError>();
  const [isPending, startTransition] = useTransition();

  const confirm = () =>
    startTransition(async () => {
      const result = await cancelSession({ sessionId, reason });
      if (!result.ok) return setError(result.code);
      closeWithPage(() => setIsOpen(false));
      onDone();
    });

  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline">{t("cancel")}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{t("cancelTitle")}</AlertDialogTitle>
        <AlertDialogDescription>{t("cancelBody")}</AlertDialogDescription>
        <FormField label={t("reason")} error={error ? errors(error) : null} hint={t("reasonHint")}>
          {(control) => <Textarea {...control} value={reason} onChange={(event) => setReason(event.target.value)} />}
        </FormField>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("back")}</AlertDialogCancel>
          <Button variant="destructive" disabled={isPending} onClick={confirm}>
            {t("cancel")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
