"use client";

import { sessionPhase } from "@/lib/academic/session-time";
import { useNow } from "@/lib/use-now";

import { ChangeSession } from "./change-session";
import { JoinButton } from "./join-button";
import { SessionLabels } from "./session-labels";
import type { ScheduleEntry } from "./types";

/** The parts of a session's page that depend on the current time. */
export function SessionNow({
  entry,
  now: initialNow,
  canChange,
}: {
  entry: ScheduleEntry;
  now: string;
  canChange: boolean;
}) {
  const now = useNow(initialNow);
  return (
    <>
      <SessionLabels entry={entry} now={now} />
      <div className="empty:hidden">
        <JoinButton entry={entry} now={now} isMain />
      </div>
      {canChange && sessionPhase(entry, now) !== "over" ? <ChangeSession entry={entry} /> : null}
    </>
  );
}
