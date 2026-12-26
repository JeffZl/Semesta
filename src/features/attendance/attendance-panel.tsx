"use client";

import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { TIME } from "@/i18n/formats";
import { canOpenAttendance, CHECK_IN_OPENS_MINUTES } from "@/lib/academic/attendance";
import { useNow } from "@/lib/use-now";

import { CloseButton } from "./close-button";
import { CorrectDialog } from "./correct-dialog";
import { LiveScreen } from "./live-screen";
import { OpenButton } from "./open-button";
import type { Mark } from "./types";
import { useLiveCodes } from "./use-live-codes";

type Props = {
  role: "assistant" | "lecturer" | "admin";
  session: { id: string; startsAt: string; endsAt: string; isCancelled: boolean };
  title: string;
  subtitle: string;
  people: readonly { id: string; name: string; nim: string | null }[];
  marks: readonly Mark[];
  /** Null when attendance was never opened. */
  window: { closedAt: string | null } | null;
  /** Only for exams: seat numbers by student. */
  seats: Readonly<Record<string, number>> | null;
  now: string;
  /** Between the buttons and the list. */
  children?: React.ReactNode;
};

/** Everything on the attendance page of one session: the QR code while it is open, and the list. */
export function AttendancePanel(props: Props) {
  const { role, session, title, subtitle, people, marks: saved, window, seats, now: initial, children } = props;
  const t = useTranslations("attendance");
  const format = useFormatter();
  const router = useRouter();
  const now = useNow(initial);
  const [isHidden, setIsHidden] = useState(false);

  const isLecturer = role === "lecturer";
  // An assistant can start it and show the code. Closing and correcting stays with the lecturer.
  const canRun = role !== "admin";
  const isStarted = now.getTime() >= Date.parse(session.startsAt);
  const isEnded = now.getTime() >= Date.parse(session.endsAt);
  const isOpen = canRun && window !== null && !window.closedAt && !session.isCancelled && !isEnded;
  const reload = useCallback(() => router.refresh(), [router]);
  const live = useLiveCodes<Mark>(`/api/attendance/${session.id}`, isOpen, reload);
  const marks = live.marks ?? saved;

  const rows = useMemo(() => {
    const byStudent = new Map(marks.map((mark) => [mark.studentId, mark]));
    return people.map((person) => ({ ...person, mark: byStudent.get(person.id) }));
  }, [people, marks]);
  const remaining = rows.filter(({ mark }) => !mark).length;
  const opensAt = new Date(Date.parse(session.startsAt) - CHECK_IN_OPENS_MINUTES * 60_000);
  const canOpen = canRun && canOpenAttendance(session, now);
  const canCorrect = role !== "assistant" && !session.isCancelled && now >= opensAt;

  const state = session.isCancelled
    ? t("cancelled")
    : window?.closedAt
      ? t("closedAt", { time: format.dateTime(new Date(window.closedAt), TIME) })
      : window
        ? t(isEnded ? "notClosed" : "isOpen")
        : isEnded
          ? t("notTaken")
          : canOpen || !canRun
            ? t(canRun ? "startHint" : "future")
            : t("opensAt", { time: format.dateTime(opensAt, TIME) });

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4">
        <p className="max-w-[70ch]">{state}</p>
        {canRun ? (
          <div className="flex flex-wrap gap-3 empty:hidden">
            {canOpen && !window ? <OpenButton sessionId={session.id} /> : null}
            {isLecturer && canOpen && window?.closedAt ? (
              <OpenButton sessionId={session.id} label={t("reopen")} isMain={false} />
            ) : null}
            {isOpen ? <Button onClick={() => setIsHidden(false)}>{t("showQr")}</Button> : null}
            {isLecturer && !session.isCancelled && isStarted && !window?.closedAt && (isEnded || isOpen) ? (
              <CloseButton sessionId={session.id} remaining={remaining} label={window ? undefined : t("closeRest")} />
            ) : null}
          </div>
        ) : null}
      </section>

      {isOpen && !isHidden ? (
        <LiveScreen
          title={title}
          subtitle={subtitle}
          total={people.length}
          arrivals={rows.flatMap(({ id, name, mark }) =>
            mark?.checkedInAt
              ? [
                  {
                    id,
                    name,
                    checkedInAt: mark.checkedInAt,
                    badge: <StatusBadge status={`attendance.${mark.status}`} />,
                  },
                ]
              : [],
          )}
          code={live.code}
          empty={live.isOver ? t("sessionOver") : live.marks ? t("lost") : null}
          action={isLecturer ? <CloseButton sessionId={session.id} remaining={remaining} /> : null}
          onHide={() => setIsHidden(true)}
        />
      ) : null}

      {children}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("list")}</h2>
        {people.length === 0 ? (
          <p className="text-muted-foreground">{t("emptyClass")}</p>
        ) : (
          <DataTable
            label={t("list")}
            rows={rows}
            rowKey={({ id }) => id}
            columns={[
              {
                key: "student",
                label: t("student"),
                isTitle: true,
                cell: ({ name, nim }) => <Person name={name} detail={nim} />,
              },
              ...(seats
                ? [
                    {
                      key: "seat",
                      label: t("seat"),
                      isNumber: true,
                      cell: ({ id }: (typeof rows)[number]) => seats[id] ?? null,
                    },
                  ]
                : []),
              {
                key: "status",
                label: t("status"),
                cell: ({ mark }) =>
                  mark ? (
                    <StatusBadge status={`attendance.${mark.status}`} />
                  ) : (
                    <span className="text-muted-foreground">{t("noStatus")}</span>
                  ),
              },
              {
                key: "time",
                label: t("time"),
                isNumber: true,
                cell: ({ mark }) => (mark?.checkedInAt ? format.dateTime(new Date(mark.checkedInAt), TIME) : null),
              },
              ...(canCorrect
                ? [
                    {
                      key: "actions",
                      label: t("actions"),
                      isAction: true,
                      cell: ({ id, name, mark }: (typeof rows)[number]) => (
                        <CorrectDialog
                          sessionId={session.id}
                          studentId={id}
                          name={name}
                          status={mark?.status ?? null}
                          needsReason={!isLecturer}
                          onSaved={live.refresh}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </section>
    </div>
  );
}
