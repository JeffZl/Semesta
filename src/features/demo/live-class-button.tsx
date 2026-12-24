"use client";

import { LoaderCircle } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { localized } from "@/i18n/localized";

import { startLiveDemoClass } from "./actions";
import type { DemoError } from "./errors";
import type { LiveClass } from "./service";

export function LiveClassButton() {
  const t = useTranslations("demoPanel.live");
  const errors = useTranslations("errors.demo");
  const format = useFormatter();
  const locale = useLocale();
  const [live, setLive] = useState<LiveClass>();
  const [error, setError] = useState<DemoError>();
  const [isPending, startTransition] = useTransition();

  const start = () => {
    setError(undefined);
    startTransition(async () => {
      const result = await startLiveDemoClass();
      if (result.ok) setLive(result.live);
      else setError(result.code);
    });
  };

  return (
    <div className="flex flex-col items-start gap-4">
      <Button variant="outline" disabled={isPending} onClick={start} className="max-md:w-full">
        {isPending ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
        {t("button")}
      </Button>
      <div role="status" className="empty:hidden">
        {live ? (
          <div className="flex flex-col items-start gap-2">
            <StatusBadge status="session.live" />
            <p className="font-medium">
              {t("class", { course: localized(live.course, locale), section: live.section })}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("until", {
                room: live.room ?? "",
                time: format.dateTime(new Date(live.endsAt), { hour: "2-digit", minute: "2-digit" }),
              })}
            </p>
          </div>
        ) : null}
      </div>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error ? errors(error) : null}
      </p>
    </div>
  );
}
