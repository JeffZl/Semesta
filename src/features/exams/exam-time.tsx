import { useFormatter } from "next-intl";

import { FULL_DATE, TIME } from "@/i18n/formats";

/** The day, with the start and end on a line of their own. */
export function ExamTime({ startsAt, endsAt }: { startsAt: string; endsAt: string }) {
  const format = useFormatter();
  const [start, end] = [new Date(startsAt), new Date(endsAt)];
  return (
    <span className="tabular-nums lg:whitespace-nowrap">
      {format.dateTime(start, { weekday: "short", ...FULL_DATE })}
      <span className="block text-muted-foreground">{format.dateTimeRange(start, end, TIME)}</span>
    </span>
  );
}
