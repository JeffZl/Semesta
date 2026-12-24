"use client";

import { AttendanceLink } from "@/features/attendance/attendance-link";
import { sessionPhase } from "@/lib/academic/session-time";
import { useNow } from "@/lib/use-now";

import { ChangeSession } from "./change-session";
import { JoinButton } from "./join-button";
import { SessionLabels } from "./session-labels";
import type { ScheduleEntry, ScheduleRole } from "./types";

/** The parts of a session's page that depend on the current time. */
export function SessionNow({
  entry,
  now: initialNow,
  canChange,
  role,
}: {
  entry: ScheduleEntry;
  now: string;
  canChange: boolean;
  /** Not for admins, who correct attendance from the class. */
  role?: ScheduleRole;
}) {
  const now = useNow(initialNow);
  return (
    <>
      <SessionLabels entry={entry} now={now} />
      <div className="empty:hidden">
        <JoinButton entry={entry} now={now} isMain />
      </div>
      {role ? <AttendanceLink entry={entry} role={role} now={now} /> : null}
      {canChange && entry.attendance === "none" && sessionPhase(entry, now) !== "over" ? (
        <ChangeSession entry={entry} />
      ) : null}
    </>
  );
}
