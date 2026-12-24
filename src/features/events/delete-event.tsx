"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";

import { deleteEvent } from "./actions";
import type { EventError } from "./errors";

/** Calls an event off, or removes one that nobody came to. */
export function DeleteEvent({ eventId, participants }: { eventId: string; participants: number }) {
  const t = useTranslations("events.delete");
  const errors = useTranslations("errors.events");
  return (
    <ActionDialog<EventError>
      label={t("button")}
      title={t("title")}
      body={t("body", { count: participants })}
      variant="outline"
      errorText={errors}
      save={() => deleteEvent(eventId)}
    />
  );
}
