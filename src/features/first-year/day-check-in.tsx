"use client";

import { useTranslations } from "next-intl";

import { CheckInPanel } from "@/features/events/check-in-panel";

import { setDayPresence } from "./actions";
import type { Newcomer } from "./queries";

type Props = {
  day: { id: string; title: string; startsAt: string; endsAt: string };
  location: string;
  people: readonly Newcomer[];
  now: string;
};

/** The same check-in as for an event, for everyone in their first year. */
export function DayCheckIn({ day, location, people, now }: Props) {
  const t = useTranslations("firstYear.groups");
  const grades = useTranslations("grades.paper");
  const errors = useTranslations("errors.firstYear");
  return (
    <CheckInPanel
      event={day}
      location={location}
      participants={people}
      now={now}
      api={`/api/orientation/${day.id}`}
      columns={[
        { key: "nim", label: grades("nim"), isExtra: true, cell: ({ nim }) => nim },
        {
          key: "group",
          label: t("group"),
          cell: ({ group }) => (group === null ? "-" : t("name", { number: group })),
        },
      ]}
      setPresence={async (studentId, isPresent) => {
        const result = await setDayPresence({ dayId: day.id, studentId, isPresent });
        return result.ok ? null : errors(result.code);
      }}
    />
  );
}
