"use client";

import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";

import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { LiveScreen } from "@/features/attendance/live-screen";
import { useLiveCodes } from "@/features/attendance/use-live-codes";
import { TIME } from "@/i18n/formats";
import { EVENT_CHECK_IN_OPENS_MINUTES, isCheckInOpen } from "@/lib/academic/events";
import { useNow } from "@/lib/use-now";

import { setPresence } from "./actions";
import type { EventError } from "./errors";
import type { Participant } from "./queries";
import type { Arrival } from "./types";
import { useEventTimes } from "./when";

type Props = {
  event: { id: string; title: string; startsAt: string; endsAt: string };
  location: string;
  participants: readonly Participant[];
  now: string;
};

/** The QR code for the screen at the door, and everyone with a place. */
export function CheckInPanel({ event, location, participants, now: initial }: Props) {
  const t = useTranslations("events.checkIn");
  const attendance = useTranslations("attendance");
  const roles = useTranslations("role");
  const errors = useTranslations("errors.events");
  const format = useFormatter();
  const times = useEventTimes();
  const router = useRouter();
  const now = useNow(initial);
  const [isShown, setIsShown] = useState(false);
  const [error, setError] = useState<EventError>();
  const [isPending, startTransition] = useTransition();

  const isOpen = isCheckInOpen(event, now);
  const opensAt = new Date(Date.parse(event.startsAt) - EVENT_CHECK_IN_OPENS_MINUTES * 60_000);
  const canMark = now >= opensAt;
  const reload = useCallback(() => router.refresh(), [router]);
  // Only while the code is on the screen. The list below comes with the page.
  const live = useLiveCodes<Arrival>(`/api/events/${event.id}`, isOpen && isShown, reload);
  // People can register until the start, so someone may arrive who was not on the list when the page loaded.
  const hasNewcomer = live.marks?.some((mark) => !participants.some(({ id }) => id === mark.id)) ?? false;
  useEffect(() => {
    if (hasNewcomer) reload();
  }, [hasNewcomer, reload]);
  const people = useMemo(() => {
    const arrived = live.marks && new Map(live.marks.map((mark) => [mark.id, mark.checkedInAt]));
    return arrived
      ? participants.map((person) => ({ ...person, checkedInAt: arrived.get(person.id) ?? null }))
      : participants;
  }, [participants, live.marks]);
  const here = people.filter(({ checkedInAt }) => checkedInAt !== null).length;

  const mark = (id: string, isPresent: boolean) =>
    startTransition(async () => {
      const result = await setPresence(id, isPresent);
      setError(result.ok ? undefined : result.code);
    });

  return (
    <section className="flex flex-col gap-4 border-t pt-6">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <p className="max-w-[70ch]">
        {isOpen ? t("isOpen") : canMark ? t("isOver") : t("opensAt", { time: times.moment(opensAt.toISOString()) })}
      </p>
      {isOpen ? (
        <Button
          className="self-start"
          onClick={() => {
            setIsShown(true);
            reload();
          }}
        >
          {t("showQr")}
        </Button>
      ) : null}
      {isOpen && isShown ? (
        <LiveScreen
          title={event.title}
          subtitle={`${times.hours(event.startsAt, event.endsAt)}, ${location}`}
          total={people.length}
          arrivals={people.flatMap(({ id, name, checkedInAt }) => (checkedInAt ? [{ id, name, checkedInAt }] : []))}
          code={live.code}
          empty={live.marks ? attendance("lost") : null}
          onHide={() => {
            setIsShown(false);
            reload();
          }}
        />
      ) : null}
      <p className="font-medium tabular-nums">{attendance("count", { here, total: people.length })}</p>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error ? errors(error) : null}
      </p>
      {people.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <DataTable
          label={t("participants")}
          rows={people}
          rowKey={({ id }) => id}
          columns={[
            { key: "name", label: t("name"), isTitle: true, cell: ({ name }) => name },
            { key: "role", label: t("role"), isExtra: true, cell: ({ role }) => roles(role) },
            {
              key: "status",
              label: t("status"),
              cell: ({ checkedInAt }) =>
                checkedInAt ? (
                  <span className="inline-flex flex-wrap items-center gap-3">
                    <StatusBadge status="event.attended" />
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {format.dateTime(new Date(checkedInAt), TIME)}
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">{t("notHere")}</span>
                ),
            },
            ...(canMark
              ? [
                  {
                    key: "actions",
                    label: attendance("actions"),
                    isAction: true,
                    cell: ({ id, name, checkedInAt }: Participant) => (
                      <Button
                        variant="outline"
                        disabled={isPending}
                        aria-label={t(checkedInAt ? "undoOne" : "markOne", { name })}
                        onClick={() => mark(id, checkedInAt === null)}
                      >
                        {t(checkedInAt ? "undo" : "mark")}
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
      )}
    </section>
  );
}
