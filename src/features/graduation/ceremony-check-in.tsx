"use client";

import { useTranslations } from "next-intl";

import { CheckInPanel } from "@/features/events/check-in-panel";

import { setCeremonyPresence } from "./actions";
import type { Graduate } from "./queries";

type Props = {
  ceremony: { id: string; startsAt: string; endsAt: string };
  location: string;
  graduates: readonly Graduate[];
  now: string;
};

/** The same check-in as for an event, with the seat, the toga, and the guests. */
export function CeremonyCheckIn({ ceremony, location, graduates, now }: Props) {
  const t = useTranslations("graduation.ceremony");
  const errors = useTranslations("errors.graduation");
  return (
    <CheckInPanel
      event={{ ...ceremony, title: t("title") }}
      location={location}
      participants={graduates}
      now={now}
      api={`/api/ceremonies/${ceremony.id}`}
      columns={[
        { key: "seat", label: t("seat"), isNumber: true, cell: ({ number }) => number },
        { key: "nim", label: t("nim"), isDetail: true, cell: ({ nim }) => nim },
        { key: "toga", label: t("toga"), isExtra: true, cell: ({ toga }) => toga },
        { key: "guests", label: t("guests"), isExtra: true, isNumber: true, cell: ({ guests }) => guests },
      ]}
      setPresence={async (id, isPresent) => {
        const result = await setCeremonyPresence(id, isPresent);
        return result.ok ? null : errors(result.code);
      }}
    />
  );
}
