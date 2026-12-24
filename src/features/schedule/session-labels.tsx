"use client";

import { useFormatter, useTranslations } from "next-intl";

import { StatusBadge } from "@/components/status-badge";
import { SHORT_DAY, TIME } from "@/i18n/formats";
import { sessionPhase } from "@/lib/academic/session-time";

import type { ScheduleEntry } from "./types";

/** "Sel, 10 Nov 13.00" */
export function useMoment() {
  const format = useFormatter();
  return (value: string) => format.dateTime(new Date(value), { ...SHORT_DAY, ...TIME });
}

/** Live, moved, and cancelled badges, with what changed and why. */
export function SessionLabels({ entry, now }: { entry: ScheduleEntry; now: Date }) {
  const t = useTranslations("schedule");
  const moment = useMoment();
  const phase = sessionPhase(entry, now);
  const isMoved = Boolean(entry.originalStartsAt) && !entry.isCancelled;
  if (phase !== "live" && !isMoved && !entry.isCancelled) return null;

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        {phase === "live" ? <StatusBadge status="session.live" /> : null}
        {isMoved ? <StatusBadge status="session.rescheduled" /> : null}
        {entry.isCancelled ? <StatusBadge status="session.cancelled" /> : null}
      </div>
      {isMoved ? (
        <p className="text-sm text-muted-foreground">{t("movedFrom", { time: moment(entry.originalStartsAt!) })}</p>
      ) : null}
      {(isMoved || entry.isCancelled) && entry.changeReason ? (
        <p className="text-sm text-muted-foreground">{t("reason", { reason: entry.changeReason })}</p>
      ) : null}
    </div>
  );
}
