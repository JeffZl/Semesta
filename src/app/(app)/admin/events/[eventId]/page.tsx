import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { navMetadata } from "@/features/admin/page-parts";
import { EventCheckIn } from "@/features/events/check-in-panel";
import { DeleteEvent } from "@/features/events/delete-event";
import { EventDialog } from "@/features/events/event-dialog";
import { EventFacts } from "@/features/events/event-facts";
import { BackLink } from "@/features/events/event-page";
import { getEvent, getParticipants } from "@/features/events/queries";
import { jakartaClock, jakartaDate } from "@/lib/academic/dates";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("events");

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const profile = await requireRole("admin");
  const event = await getEvent((await params).eventId, profile.id);
  if (!event) notFound();
  const t = await getTranslations("events");
  const participants = await getParticipants(event.id);
  const now = new Date();
  const isOver = now >= new Date(event.endsAt);
  const [starts, ends, closes] = [event.startsAt, event.endsAt, event.registrationClosesAt].map(
    (moment) => new Date(moment),
  ) as [Date, Date, Date];
  const canDelete = participants.every(({ checkedInAt }) => checkedInAt === null);

  return (
    <div className="flex flex-col gap-8">
      <BackLink href="/admin/events" label={t("back")} />
      <EventFacts event={event}>
        {isOver && !canDelete ? null : (
          <div className="flex flex-wrap gap-3">
            {isOver ? null : (
              <EventDialog
                // A saved change starts the form again with the new values.
                key={JSON.stringify(event)}
                profileId={profile.id}
                event={{
                  id: event.id,
                  title: event.title,
                  kind: event.kind,
                  speaker: event.speaker ?? "",
                  location: event.location,
                  date: jakartaDate(starts),
                  startTime: jakartaClock(starts),
                  endTime: jakartaClock(ends),
                  deadlineDate: jakartaDate(closes),
                  deadlineTime: jakartaClock(closes),
                  quota: event.quota,
                  description: event.description,
                  hasPoster: event.posterUrl !== null,
                }}
              />
            )}
            {canDelete ? <DeleteEvent eventId={event.id} participants={isOver ? 0 : participants.length} /> : null}
          </div>
        )}
      </EventFacts>
      <EventCheckIn
        event={{ id: event.id, title: event.title, startsAt: event.startsAt, endsAt: event.endsAt }}
        location={event.location}
        participants={participants}
        now={now.toISOString()}
      />
    </div>
  );
}
