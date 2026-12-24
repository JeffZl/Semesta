import { useFormatter } from "next-intl";

import { FULL_DATE, TIME } from "@/i18n/formats";

/** The day and hours of an event, such as "Kamis, 24 Desember 2026" and "08.00 – 21.00". */
export function useEventTimes() {
  const format = useFormatter();
  const time = (moment: string) => format.dateTime(new Date(moment), TIME);
  return {
    day: (moment: string) => format.dateTime(new Date(moment), { weekday: "long", ...FULL_DATE }),
    hours: (startsAt: string, endsAt: string) => `${time(startsAt)} – ${time(endsAt)}`,
    moment: (moment: string) => format.dateTime(new Date(moment), { ...FULL_DATE, ...TIME }),
  };
}
