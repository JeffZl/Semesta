import { useFormatter, useTranslations } from "next-intl";

import { TIME } from "@/i18n/formats";
import { addDays, atJakarta } from "@/lib/academic/dates";

import type { OfferedClass } from "./types";

/** Any Monday. Only the name of the day is shown. */
const A_MONDAY = "2024-01-01";
export const weekdayDate = (weekday: number) => atJakarta(addDays(A_MONDAY, weekday - 1), "12:00");

/** Such as "Senin, 07.30-10.00", or a note that a thesis or an internship has no weekly time. */
export function MeetingTime({ meetings }: Pick<OfferedClass, "meetings">) {
  const t = useTranslations("krs");
  const format = useFormatter();
  if (meetings.length === 0) return <>{t("noWeeklyTime")}</>;
  return (
    <>
      {meetings.map(({ weekday, startTime, endTime }) => (
        <span key={`${weekday}-${startTime}`} className="block tabular-nums">
          {t("meeting", {
            day: format.dateTime(weekdayDate(weekday), { weekday: "long" }),
            start: format.dateTime(atJakarta(A_MONDAY, startTime), TIME),
            end: format.dateTime(atJakarta(A_MONDAY, endTime), TIME),
          })}
        </span>
      ))}
    </>
  );
}
