import { CalendarDays, MapPin } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { StatusBadge } from "@/components/status-badge";
import { eventState } from "@/lib/academic/events";

import { Poster } from "./poster";
import type { CampusEvent } from "./queries";
import { useEventTimes } from "./when";

type Props = { events: readonly CampusEvent[]; role: "student" | "lecturer"; now: Date };

/** Posters first, because that is how people recognize an event. */
export function EventList({ events, role, now }: Props) {
  const t = useTranslations("events");
  const times = useEventTimes();
  return (
    <ul className="grid gap-x-8 lg:grid-cols-2">
      {events.map((event, index) => {
        const state = eventState(event, event.own, now);
        return (
          <li key={event.id} className="flex gap-4 border-b py-5 md:gap-6">
            <Poster
              url={event.posterUrl}
              kind={event.kind}
              sizes="(min-width: 768px) 160px, 104px"
              className="w-26 self-start md:w-40"
              isFirst={index < 2}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div>
                <p className="text-sm text-muted-foreground">{t(`kinds.${event.kind}`)}</p>
                <h2 className="font-bold md:text-lg">
                  <Link
                    href={`/${role}/events/${event.id}`}
                    className="flex min-h-11 min-w-11 items-center [overflow-wrap:anywhere] underline-offset-4 hover:underline"
                  >
                    {event.title}
                  </Link>
                </h2>
              </div>
              <p className="flex gap-2 text-sm tabular-nums">
                <CalendarDays aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>
                  {times.day(event.startsAt)}
                  <span className="block text-muted-foreground">{times.hours(event.startsAt, event.endsAt)}</span>
                </span>
              </p>
              <p className="flex gap-2 text-sm">
                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 [overflow-wrap:anywhere]">{event.location}</span>
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                <StatusBadge status={`event.${state}`} />
                {state === "open" ? (
                  <span className="tabular-nums">{t("seatsLeft", { count: event.quota - event.taken })}</span>
                ) : null}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
