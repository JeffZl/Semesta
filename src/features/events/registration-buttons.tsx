"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { ActionDialog } from "@/components/action-dialog";
import { Button } from "@/components/ui/button";

import { cancelRegistration, registerForEvent } from "./actions";
import type { EventError } from "./errors";

export function RegisterButton({ eventId }: { eventId: string }) {
  const t = useTranslations("events");
  const errors = useTranslations("errors.events");
  const [error, setError] = useState<EventError>();
  const [isPending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await registerForEvent(eventId);
            setError(result.ok ? undefined : result.code);
          })
        }
      >
        {t("register")}
      </Button>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error ? errors(error) : null}
      </p>
    </div>
  );
}

export function CancelRegistration({ eventId }: { eventId: string }) {
  const t = useTranslations("events");
  const errors = useTranslations("errors.events");
  return (
    <ActionDialog<EventError>
      label={t("cancel.button")}
      title={t("cancel.title")}
      body={t("cancel.body")}
      variant="outline"
      errorText={errors}
      save={() => cancelRegistration(eventId)}
    />
  );
}
