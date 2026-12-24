"use client";

import { Video } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { TIME } from "@/i18n/formats";
import { canJoin, joinOpensAt, sessionPhase } from "@/lib/academic/session-time";

import type { ScheduleEntry } from "./types";

type Props = {
  entry: Pick<ScheduleEntry, "mode" | "meetingUrl" | "startsAt" | "endsAt" | "isCancelled">;
  now: Date;
  isMain?: boolean;
};

/** Works from 15 minutes before the start until the end. Before that, it says when it opens. */
export function JoinButton({ entry, now, isMain = false }: Props) {
  const t = useTranslations("schedule.join");
  const format = useFormatter();
  if (entry.mode !== "online" || !entry.meetingUrl || ["over", "cancelled"].includes(sessionPhase(entry, now)))
    return null;

  if (!canJoin(entry, now)) {
    return (
      <Button variant="outline" disabled className="h-auto min-h-11 py-2 whitespace-normal">
        <Video aria-hidden />
        {t("opensAt", { time: format.dateTime(joinOpensAt(entry.startsAt), TIME) })}
      </Button>
    );
  }
  return (
    <Button asChild variant={isMain ? "default" : "outline"}>
      <a href={entry.meetingUrl} target="_blank" rel="noopener noreferrer">
        <Video aria-hidden />
        {t("now")}
      </a>
    </Button>
  );
}
