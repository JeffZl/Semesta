import { useTranslations } from "next-intl";

import { Poster } from "./poster";
import type { CampusEvent } from "./queries";
import { useEventTimes } from "./when";

type Props = {
  event: CampusEvent;
  badge?: React.ReactNode;
  /** Buttons, between the facts and the description. */
  children?: React.ReactNode;
};

/** The poster with everything there is to know, for everyone. */
export function EventFacts({ event, badge, children }: Props) {
  const t = useTranslations("events");
  const times = useEventTimes();
  const facts = [
    { key: "date" as const, value: times.day(event.startsAt) },
    { key: "time" as const, value: times.hours(event.startsAt, event.endsAt) },
    { key: "location" as const, value: event.location },
    ...(event.speaker ? [{ key: "speaker" as const, value: event.speaker }] : []),
    { key: "seats" as const, value: t("seatsTaken", { taken: event.taken, quota: event.quota }) },
    { key: "deadline" as const, value: times.moment(event.registrationClosesAt) },
  ];
  return (
    <div className="grid items-start gap-6 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-8 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <Poster
        url={event.posterUrl}
        kind={event.kind}
        sizes="(min-width: 1024px) 320px, (min-width: 768px) 240px, 100vw"
        className="w-full max-w-80 max-md:max-w-60"
        isFirst
      />
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground">{t(`kinds.${event.kind}`)}</p>
          <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{event.title}</h1>
          {badge}
        </div>
        <dl className="grid gap-x-8 gap-y-4 border-y py-4 lg:grid-cols-2">
          {facts.map(({ key, value }) => (
            <div key={key} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{t(`facts.${key}`)}</dt>
              <dd className="font-medium [overflow-wrap:anywhere] tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {children}
        <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{event.description}</p>
      </div>
    </div>
  );
}
