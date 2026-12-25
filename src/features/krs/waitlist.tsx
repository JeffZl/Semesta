"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { localized } from "@/i18n/localized";

import { joinWaitlist, leaveWaitlist, type KrsResult } from "./actions";
import { MeetingTime } from "./meeting-time";
import type { OfferedClass } from "./types";

/** The full classes next to a submitted KRS: those the student waits for, and those they could still wait for. */
export function Waitlist({ classes }: { classes: readonly OfferedClass[] }) {
  const t = useTranslations("krs.queue");
  const krs = useTranslations("krs");
  const errors = useTranslations("errors.krs");
  const locale = useLocale();
  const [failure, setFailure] = useState<Extract<KrsResult, { ok: false }>>();
  const [isSaving, startSaving] = useTransition();
  if (classes.length === 0) return null;

  const run = (action: () => Promise<KrsResult>) =>
    startSaving(async () => {
      const result = await action();
      setFailure(result.ok ? undefined : result);
    });

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold">{t("title")}</h2>
        <p className="max-w-[70ch] text-sm text-muted-foreground">{t("hint")}</p>
      </div>
      {failure ? (
        <p role="alert" className="text-sm text-destructive">
          {errors(failure.code)}
        </p>
      ) : null}
      <ul className="divide-y overflow-hidden rounded-md border bg-surface">
        {classes.map((item) => {
          const label = { course: localized(item.name, locale), section: item.section };
          const isWaiting = item.place !== null;
          return (
            <li key={item.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1 text-sm">
                <h3 className="text-base font-medium">{label.course}</h3>
                <p className="text-muted-foreground">
                  {krs("classLine", { code: item.code, section: item.section, sks: item.sks })}
                </p>
                <div>
                  <MeetingTime meetings={item.meetings} />
                </div>
                <p className={isWaiting ? "font-medium tabular-nums" : "text-muted-foreground tabular-nums"}>
                  {isWaiting
                    ? t("place", { place: item.place!, waiting: item.waiting })
                    : t("waiting", { count: item.waiting })}
                </p>
              </div>
              <Button
                variant="outline"
                disabled={isSaving}
                aria-label={t(isWaiting ? "leaveLabel" : "joinLabel", label)}
                onClick={() => run(() => (isWaiting ? leaveWaitlist(item.id) : joinWaitlist({ classId: item.id })))}
              >
                {t(isWaiting ? "leave" : "join")}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
