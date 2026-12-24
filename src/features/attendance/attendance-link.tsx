"use client";

import { ScanLine } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import type { ScheduleEntry, TimetableRole } from "@/features/schedule/types";
import { canOpenAttendance } from "@/lib/academic/attendance";

import { OpenButton } from "./open-button";

type Props = { entry: ScheduleEntry; role: TimetableRole; now: Date };

/** On a timetable: "Mulai Presensi" for the lecturer, and "Scan" or the own status for the student. */
export function AttendanceLink({ entry, role, now }: Props) {
  const t = useTranslations("attendance");
  const scan = useTranslations("scan");
  const isEnded = now.getTime() >= Date.parse(entry.endsAt);
  if (entry.isCancelled) return null;

  if (role !== "lecturer") {
    if (entry.ownStatus) return <StatusBadge status={`attendance.${entry.ownStatus}`} className="self-start" />;
    if (role === "parent" || entry.attendance !== "open" || isEnded) return null;
    return (
      <Button asChild className="self-start">
        <Link href="/student/scan">
          <ScanLine aria-hidden />
          {scan("open")}
        </Link>
      </Button>
    );
  }

  const href = `/lecturer/classes/${entry.classId}/attendance/${entry.id}`;
  if (entry.attendance === "none" && canOpenAttendance(entry, now)) {
    return <OpenButton sessionId={entry.id} href={href} />;
  }
  if (entry.attendance === "none" && !isEnded) return null;
  const isRunning = entry.attendance === "open" && !isEnded;
  return (
    <Button asChild variant={isRunning ? "default" : "outline"} className="self-start">
      <Link href={href}>{t(isRunning ? "continue" : entry.attendance === "closed" ? "view" : "record")}</Link>
    </Button>
  );
}
