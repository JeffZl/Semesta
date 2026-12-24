"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ActionDialog } from "@/components/action-dialog";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FileField } from "@/features/learning/file-field";
import { uploadFile } from "@/features/learning/use-upload";
import { EVENT_KINDS, type EventKind } from "@/lib/academic/events";

import { saveEvent } from "./actions";
import { toEventError, type EventError } from "./errors";

/** The event as the form shows it, with days and hours in Jakarta. */
export type EventFields = {
  id: string;
  title: string;
  kind: EventKind;
  speaker: string;
  location: string;
  date: string;
  startTime: string;
  endTime: string;
  deadlineDate: string;
  deadlineTime: string;
  quota: number;
  description: string;
  hasPoster: boolean;
};

/** Adds an event, or changes one. */
export function EventDialog({ profileId, event }: { profileId: string; event?: EventFields }) {
  const t = useTranslations("events.form");
  const kinds = useTranslations("events.kinds");
  const facts = useTranslations("events.facts");
  const errors = useTranslations("errors.events");
  const [poster, setPoster] = useState<File | null>(null);

  const save = async (form: FormData) => {
    let uploadId: string | null = null;
    if (poster) {
      const uploaded = await uploadFile(poster, "event-posters", profileId);
      if (!uploaded.ok) return { ok: false as const, code: toEventError(uploaded.code) };
      uploadId = uploaded.uploadId;
    }
    const result = await saveEvent({
      ...Object.fromEntries(form),
      eventId: event?.id ?? null,
      uploadId,
      removePoster: form.get("removePoster") === "on",
    });
    if (result.ok) setPoster(null);
    return result;
  };

  return (
    <ActionDialog<EventError>
      label={t(event ? "edit" : "add")}
      submit={t(event ? "save" : "add")}
      title={t(event ? "edit" : "add")}
      variant={event ? "outline" : "default"}
      errorText={errors}
      fieldCodes={[
        "title_required",
        "location_required",
        "date_required",
        "invalid_time",
        "deadline_required",
        "invalid_deadline",
        "invalid_quota",
        "quota_too_small",
        "description_required",
        "file_type",
        "file_size",
      ]}
      save={save}
    >
      {(error) => (
        <>
          <FormField label={t("title")} error={error("title_required")}>
            {(field) => <Input {...field} name="title" maxLength={150} defaultValue={event?.title} />}
          </FormField>
          <FormField label={t("kind")}>
            {(field) => (
              <Select {...field} name="kind" defaultValue={event?.kind ?? "seminar"}>
                {EVENT_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {kinds(kind)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={facts("speaker")} hint={t("speakerHint")}>
            {(field) => <Input {...field} name="speaker" maxLength={200} defaultValue={event?.speaker} />}
          </FormField>
          <FormField label={facts("location")} error={error("location_required")}>
            {(field) => <Input {...field} name="location" maxLength={200} defaultValue={event?.location} />}
          </FormField>
          <FormField label={facts("date")} error={error("date_required", "invalid_time")}>
            {(field) => <Input {...field} type="date" name="date" defaultValue={event?.date} />}
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label={t("startTime")}>
              {(field) => <Input {...field} type="time" name="startTime" defaultValue={event?.startTime} />}
            </FormField>
            <FormField label={t("endTime")}>
              {(field) => <Input {...field} type="time" name="endTime" defaultValue={event?.endTime} />}
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label={t("deadlineDate")} error={error("deadline_required", "invalid_deadline")}>
              {(field) => <Input {...field} type="date" name="deadlineDate" defaultValue={event?.deadlineDate} />}
            </FormField>
            <FormField label={t("deadlineTime")}>
              {(field) => <Input {...field} type="time" name="deadlineTime" defaultValue={event?.deadlineTime} />}
            </FormField>
          </div>
          <FormField label={t("quota")} error={error("invalid_quota", "quota_too_small")}>
            {(field) => (
              <Input {...field} name="quota" inputMode="numeric" maxLength={4} defaultValue={event?.quota ?? 50} />
            )}
          </FormField>
          <FormField label={t("description")} error={error("description_required")}>
            {(field) => (
              <Textarea
                {...field}
                name="description"
                className="min-h-32"
                maxLength={3000}
                defaultValue={event?.description}
              />
            )}
          </FormField>
          <FileField
            label={t("poster")}
            types={t("posterTypes")}
            accept=".png,.jpg,.jpeg"
            error={error("file_type", "file_size")}
            onChange={setPoster}
          />
          {event?.hasPoster ? <CheckboxField name="removePoster" label={t("removePoster")} /> : null}
          {event ? <p className="text-sm text-muted-foreground">{t("changeHint")}</p> : null}
        </>
      )}
    </ActionDialog>
  );
}
