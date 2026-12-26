import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

type Tone = "present" | "late" | "excused" | "absent" | "neutral" | "off" | "live";

/** The mark is a session cell, so a badge and the strip read as one system. */
const MARK: Record<Tone, string> = {
  present: "bg-present",
  late: "bg-late",
  excused: "bg-excused",
  absent: "bg-absent",
  neutral: "border border-muted-foreground",
  off: "border border-dashed border-muted-foreground",
  live: "bg-live-foreground",
};

const TONES = {
  "attendance.present": "present",
  "attendance.late": "late",
  "attendance.excused": "excused",
  "attendance.absent": "absent",
  "session.live": "live",
  "session.rescheduled": "excused",
  "session.cancelled": "off",
  "krs.draft": "neutral",
  "krs.submitted": "excused",
  "krs.approved": "present",
  "krs.rejected": "absent",
  "leave.pending": "neutral",
  "leave.approved": "present",
  "leave.rejected": "absent",
  "request.advisor": "neutral",
  "request.admin": "excused",
  "request.approved": "present",
  "request.rejected": "absent",
  "appeal.lecturer": "neutral",
  "appeal.admin": "excused",
  "appeal.kept": "off",
  "appeal.corrected": "present",
  "appeal.refused": "absent",
  "consultation.free": "neutral",
  "consultation.booked": "present",
  "consultation.cancelled": "off",
  "assignment.open": "neutral",
  "assignment.due_today": "live",
  "assignment.late_open": "late",
  "assignment.missing": "absent",
  "assignment.submitted": "excused",
  "assignment.submitted_late": "late",
  "assignment.scored": "present",
  "thesis.submitted": "excused",
  "thesis.returned": "absent",
  "thesis.guidance": "neutral",
  "thesis.defense": "excused",
  "thesis.revision": "late",
  "thesis.final": "excused",
  "thesis.finished": "present",
  "internship.submitted": "excused",
  "internship.returned": "absent",
  "internship.active": "neutral",
  "internship.report": "excused",
  "internship.finished": "present",
  "mbkm.advisor": "neutral",
  "mbkm.admin": "excused",
  "mbkm.active": "neutral",
  "mbkm.finished": "present",
  "mbkm.rejected": "absent",
  "assistant.submitted": "neutral",
  "assistant.chosen": "excused",
  "assistant.running": "present",
  "assistant.finished": "present",
  "assistant.over": "off",
  "assistant.rejected": "absent",
  "assistant.ended": "off",
  "guidance.pending": "neutral",
  "guidance.confirmed": "present",
  "guidance.returned": "absent",
  "defense.failed": "absent",
  "defense.passed": "present",
  "defense.revisions": "late",
  "graduation.waiting": "neutral",
  "graduation.ready": "excused",
  "graduation.submitted": "excused",
  "graduation.graduated": "present",
  "activity.pending": "neutral",
  "activity.approved": "present",
  "activity.rejected": "absent",
  "clearance.unchecked": "neutral",
  "clearance.cleared": "present",
  "clearance.blocked": "absent",
  "student.active": "present",
  "student.on_leave": "excused",
  "student.inactive": "absent",
  "student.graduated": "present",
  "student.withdrawn": "off",
  "student.pending": "neutral",
  "aid.submitted": "excused",
  "aid.approved": "present",
  "aid.rejected": "absent",
  "aid.ended": "off",
  "bill.unpaid": "neutral",
  "bill.overdue": "absent",
  "bill.paid": "present",
  "event.open": "neutral",
  "event.full": "absent",
  "event.closed": "off",
  "event.over": "off",
  "event.registered": "excused",
  "event.check_in": "live",
  "event.attended": "present",
  "event.missed": "absent",
  "event.upcoming": "neutral",
} as const satisfies Record<string, Tone>;

export type Status = keyof typeof TONES;
export const STATUSES = Object.keys(TONES) as Status[];

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const t = useTranslations("status");
  const tone = TONES[status];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap",
        tone === "live" ? "border-live bg-live text-live-foreground" : "bg-surface text-foreground",
        className,
      )}
    >
      <span aria-hidden className={cn("size-3 shrink-0 rounded-cell", MARK[tone])} />
      {t(status)}
    </span>
  );
}
