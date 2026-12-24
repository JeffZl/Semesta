import { useEventTimes } from "./when";

/** Day and hours on two lines, for a table. */
export function EventWhen({ event }: { event: { startsAt: string; endsAt: string } }) {
  const times = useEventTimes();
  return (
    <span className="tabular-nums">
      {times.day(event.startsAt)}
      <span className="block text-sm text-muted-foreground">{times.hours(event.startsAt, event.endsAt)}</span>
    </span>
  );
}
