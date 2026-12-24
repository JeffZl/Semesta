import { useFormatter } from "next-intl";

import { LONG_DAY, TIME } from "@/i18n/formats";

/** A day and time, such as "Kamis, 24 Desember 23.59". */
export function useDayTime() {
  const format = useFormatter();
  return (moment: string) => format.dateTime(new Date(moment), { ...LONG_DAY, ...TIME });
}
