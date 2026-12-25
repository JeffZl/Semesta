"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ActionDialog } from "@/components/action-dialog";
import { SegmentedControl } from "@/components/segmented-control";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { MAX_SLOTS, SLOT_MINUTES } from "@/lib/academic/consultations";

import { bookSlot, cancelSlot, giveBackSlot, openSlots, saveNote } from "./actions";
import type { ConsultationError } from "./errors";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const MODES = ["onsite", "online"] as const;

/** Several slots in a row, so a free morning is one form. */
export function OpenSlotsDialog({ today }: { today: string }) {
  const t = useTranslations("consultations.open");
  const change = useTranslations("schedule.change");
  const errors = useTranslations("errors.consultations");
  const [mode, setMode] = useState<(typeof MODES)[number]>("onsite");
  return (
    <ActionDialog<ConsultationError>
      label={t("button")}
      title={t("button")}
      body={t("body")}
      errorText={errors}
      fieldCodes={[
        "date_required",
        "time_required",
        "invalid_time",
        "lecturer_busy",
        "invalid_slots",
        "room_required",
        "meeting_url_required",
      ]}
      save={(form) =>
        openSlots({
          date: text(form, "date"),
          startTime: text(form, "startTime"),
          minutes: text(form, "minutes"),
          count: text(form, "count"),
          mode,
          room: text(form, "room"),
          meetingUrl: text(form, "meetingUrl"),
        })
      }
    >
      {(error) => (
        <>
          <div className="grid grid-cols-2 gap-4">
            <FormField label={change("date")} error={error("date_required")}>
              {(field) => <Input {...field} type="date" name="date" min={today} defaultValue={today} />}
            </FormField>
            <FormField label={change("startTime")} error={error("time_required", "invalid_time", "lecturer_busy")}>
              {(field) => <Input {...field} type="time" name="startTime" />}
            </FormField>
            <FormField label={t("length")}>
              {(field) => (
                <Select {...field} name="minutes" defaultValue="30">
                  {SLOT_MINUTES.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {t("minutes", { minutes })}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField label={t("count")} error={error("invalid_slots")}>
              {(field) => (
                <Select {...field} name="count" defaultValue="4">
                  {Array.from({ length: MAX_SLOTS }, (_, index) => (
                    <option key={index} value={index + 1}>
                      {index + 1}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          </div>
          <SegmentedControl
            label={change("mode")}
            options={MODES.map((value) => ({ value, label: change(value) }))}
            value={mode}
            onChange={setMode}
          />
          {mode === "onsite" ? (
            <FormField label={change("room")} error={error("room_required")}>
              {(field) => <Input {...field} name="room" maxLength={100} />}
            </FormField>
          ) : (
            <FormField
              label={change("meetingUrl")}
              hint={change("meetingUrlHint")}
              error={error("meeting_url_required")}
            >
              {(field) => <Input {...field} type="url" inputMode="url" name="meetingUrl" maxLength={500} />}
            </FormField>
          )}
        </>
      )}
    </ActionDialog>
  );
}

export function BookDialog({ slotId, when }: { slotId: string; when: string }) {
  const t = useTranslations("consultations.book");
  const errors = useTranslations("errors.consultations");
  return (
    <ActionDialog<ConsultationError>
      label={t("button")}
      name={t("one", { when })}
      title={t("title")}
      body={when}
      submit={t("save")}
      variant="outline"
      errorText={errors}
      fieldCodes={["topic_required", "too_long"]}
      save={(form) => bookSlot({ slotId, topic: text(form, "topic") })}
    >
      {(error) => (
        <FormField label={t("topic")} hint={t("topicHint")} error={error("topic_required", "too_long")}>
          {(field) => <Textarea {...field} name="topic" maxLength={300} />}
        </FormField>
      )}
    </ActionDialog>
  );
}

export function GiveBackDialog({ slotId, when }: { slotId: string; when: string }) {
  const t = useTranslations("consultations.giveBack");
  const errors = useTranslations("errors.consultations");
  return (
    <ActionDialog<ConsultationError>
      label={t("button")}
      title={t("title")}
      body={t("body", { when })}
      variant="outline"
      errorText={errors}
      save={() => giveBackSlot(slotId)}
    />
  );
}

/** A free slot just goes away. For a booked one the student reads the reason. */
export function CancelSlotDialog({ slotId, when, student }: { slotId: string; when: string; student: string | null }) {
  const t = useTranslations("consultations.cancel");
  const errors = useTranslations("errors.consultations");
  return (
    <ActionDialog<ConsultationError>
      label={t(student ? "button" : "remove")}
      name={t(student ? "one" : "removeOne", { when })}
      title={t(student ? "one" : "removeOne", { when })}
      body={student ? t("body", { name: student }) : undefined}
      variant="outline"
      errorText={errors}
      fieldCodes={["reason_required", "too_long"]}
      save={(form) => cancelSlot({ slotId, reason: text(form, "reason") })}
    >
      {(error) =>
        student ? (
          <FormField label={t("reason")} error={error("reason_required", "too_long")}>
            {(field) => <Textarea {...field} name="reason" maxLength={300} />}
          </FormField>
        ) : null
      }
    </ActionDialog>
  );
}

export function NoteDialog({ slotId, student, note }: { slotId: string; student: string; note: string | null }) {
  const t = useTranslations("consultations.note");
  const errors = useTranslations("errors.consultations");
  return (
    <ActionDialog<ConsultationError>
      label={t(note ? "change" : "add")}
      name={t(note ? "changeOne" : "addOne", { name: student })}
      title={t(note ? "changeOne" : "addOne", { name: student })}
      submit={t("save")}
      variant="outline"
      errorText={errors}
      fieldCodes={["too_long"]}
      save={(form) => saveNote({ slotId, note: text(form, "note") })}
    >
      {(error) => (
        <FormField label={t("label")} hint={t("hint")} error={error("too_long")}>
          {(field) => <Textarea {...field} name="note" maxLength={2000} defaultValue={note ?? ""} />}
        </FormField>
      )}
    </ActionDialog>
  );
}
