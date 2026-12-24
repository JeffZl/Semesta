import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { addDays, jakartaDate } from "@/lib/academic/dates";
import { eventState } from "@/lib/academic/events";

import { getEvents } from "./queries";
import { EventWhen } from "./event-when";

/** Events of today and tomorrow where this person has a place. Often nothing. */
export async function HomeEvents({ role, profileId }: { role: "student" | "lecturer"; profileId: string }) {
  const t = await getTranslations("events");
  const now = new Date();
  const tomorrow = addDays(jakartaDate(now), 1);
  const events = (await getEvents(profileId)).filter(
    ({ own, startsAt, endsAt }) => own && new Date(endsAt) > now && jakartaDate(new Date(startsAt)) <= tomorrow,
  );
  if (events.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("home")}</h2>
      <ul className="divide-y rounded-md border bg-surface">
        {events.map((event) => (
          <li key={event.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="font-medium">{event.title}</h3>
              <p className="text-sm text-muted-foreground">
                <EventWhen event={event} />
                <span className="block">{event.location}</span>
              </p>
              <StatusBadge status={`event.${eventState(event, event.own, now)}`} className="mt-1 self-start" />
            </div>
            <Button asChild variant="outline" className="self-start md:self-center">
              <Link href={`/${role}/events/${event.id}`}>{t("open")}</Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
