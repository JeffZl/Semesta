import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { getJournaledSessions } from "@/features/journal/queries";
import { getOwnLeave } from "@/features/leave/queries";
import { RequestDialog } from "@/features/leave/request-dialog";
import { classPath, type ClassRole } from "@/features/learning/class-frame";
import type { ClassSummary } from "@/features/learning/queries";
import { sessionOptions } from "@/features/learning/session-options";
import { SHORT_DAY, TIME } from "@/i18n/formats";
import { attendanceStanding, canRequestLeave } from "@/lib/academic/attendance";
import { needsJournal } from "@/lib/academic/journal";
import { isRecorded, type AttendanceStatus } from "@/lib/academic/session-strip";

import { getCounts, getSessionStates } from "./queries";
import { Standing } from "./standing";

type Props = { role: ClassRole; found: ClassSummary };

export async function AttendanceTab({ role, found }: Props) {
  const t = await getTranslations("attendance.sessions");
  if (found.sessions.length === 0) return <p className="text-muted-foreground">{t("empty")}</p>;
  return role === "student" ? <OwnAttendance found={found} /> : <ClassAttendance role={role} found={found} />;
}

/** The student's own status in every session, what is left, and where to ask for leave. */
async function OwnAttendance({ found }: { found: ClassSummary }) {
  const t = await getTranslations("attendance");
  const leaveText = await getTranslations("leave");
  const format = await getFormatter();
  const [states, requests, names] = await Promise.all([
    getSessionStates("student", found.id),
    getOwnLeave(found.id),
    sessionOptions(found.sessions),
  ]);
  const now = new Date();
  const rows = found.sessions.map((session, index) => {
    const state = states.get(session.id);
    const status: AttendanceStatus | null = state && isRecorded(state) ? state : null;
    return {
      session,
      name: names[index]!.label,
      status,
      request: requests.find(({ sessionId }) => sessionId === session.id),
    };
  });
  const standing = attendanceStanding(
    rows.flatMap(({ session, status }) => (status ? [{ type: session.type, status }] : [])),
  );

  return (
    <div className="flex flex-col gap-6">
      <Standing standing={standing} />
      <DataTable
        label={t("sessions.title")}
        rows={rows}
        rowKey={({ session }) => session.id}
        columns={[
          { key: "session", label: t("sessions.session"), isTitle: true, cell: ({ name }) => name },
          {
            key: "date",
            label: t("sessions.date"),
            cell: ({ session }) => (
              <span className="tabular-nums">
                {format.dateTime(new Date(session.starts_at), { ...SHORT_DAY, ...TIME })}
              </span>
            ),
          },
          {
            key: "status",
            label: t("status"),
            cell: ({ session, status, request }) => (
              <span className="flex flex-wrap gap-2 max-md:justify-end">
                {session.status === "cancelled" ? (
                  <StatusBadge status="session.cancelled" />
                ) : status ? (
                  <StatusBadge status={`attendance.${status}`} />
                ) : request ? null : (
                  <span className="text-muted-foreground">
                    {t(new Date(session.starts_at) > now ? "sessions.upcoming" : "sessions.none")}
                  </span>
                )}
                {request && request.status !== "approved" ? <StatusBadge status={`leave.${request.status}`} /> : null}
                {request?.status === "rejected" && request.note ? (
                  <span className="w-full text-sm text-muted-foreground">
                    {leaveText("note", { note: request.note })}
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: "actions",
            label: t("actions"),
            isAction: true,
            cell: ({ session, name, status, request }) => (
              <>
                {request ? (
                  <Button asChild variant="outline">
                    <a href={`/api/files/leave/${request.id}`} target="_blank" rel="noopener noreferrer">
                      {leaveText("openLetter")}
                    </a>
                  </Button>
                ) : null}
                {canRequestLeave(
                  {
                    type: session.type,
                    startsAt: session.starts_at,
                    endsAt: session.ends_at,
                    isCancelled: session.status === "cancelled",
                    status,
                    hasOpenRequest: request !== undefined && request.status !== "rejected",
                  },
                  now,
                ) ? (
                  <RequestDialog sessionId={session.id} session={name} />
                ) : null}
              </>
            ),
          },
        ]}
      />
    </div>
  );
}

/** The result of every session, with a link to its list. The journal is not for an assistant. */
async function ClassAttendance({ role, found }: { role: Exclude<ClassRole, "student">; found: ClassSummary }) {
  const t = await getTranslations("attendance");
  const format = await getFormatter();
  const journal = await getTranslations("journal");
  const [counts, names, journaled] = await Promise.all([
    getCounts(found.id),
    sessionOptions(found.sessions),
    role === "assistant" ? new Set<string>() : getJournaledSessions(found.id),
  ]);
  const now = new Date();
  type Row = { session: ClassSummary["sessions"][number]; name: string };
  const journalColumn = {
    key: "journal",
    label: journal("title"),
    cell: ({ session }: Row) =>
      journaled.has(session.id) ? (
        journal("state.done")
      ) : needsJournal(
          {
            type: session.type,
            startsAt: session.starts_at,
            endsAt: session.ends_at,
            isCancelled: session.status === "cancelled",
          },
          now,
        ) ? (
        <span className="font-medium">{journal("state.missing")}</span>
      ) : null,
  };
  return (
    <DataTable
      label={t("sessions.title")}
      rows={found.sessions.map((session, index) => ({ session, name: names[index]!.label }))}
      rowKey={({ session }) => session.id}
      columns={[
        {
          key: "session",
          label: t("sessions.session"),
          isTitle: true,
          cell: ({ session, name }) => (
            <Link
              href={`${classPath(role, found.id)}/attendance/${session.id}`}
              className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
            >
              {name}
            </Link>
          ),
        },
        {
          key: "date",
          label: t("sessions.date"),
          cell: ({ session }) => (
            <span className="tabular-nums">
              {format.dateTime(new Date(session.starts_at), { ...SHORT_DAY, ...TIME })}
            </span>
          ),
        },
        {
          key: "result",
          label: t("sessions.result"),
          cell: ({ session }) => {
            const count = counts.get(session.id);
            if (session.status === "cancelled") return <StatusBadge status="session.cancelled" />;
            if (count) return <span className="tabular-nums">{t("sessions.counts", count)}</span>;
            return (
              <span className="text-muted-foreground">
                {t(new Date(session.starts_at) > now ? "sessions.upcoming" : "sessions.none")}
              </span>
            );
          },
        },
        ...(role === "assistant" ? [] : [journalColumn]),
      ]}
    />
  );
}
