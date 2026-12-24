/** Marks inside a table. The same row always shows the numbers, so these are only for the eye. */
const TRACK = "relative block h-2 w-32 rounded-full bg-border md:w-40 lg:w-64";
const clamp = (value: number) => Math.min(100, Math.max(0, value));

export function ShareBar({ share }: { share: number }) {
  return (
    <span aria-hidden className={TRACK}>
      <span
        className="absolute inset-y-0 left-0 rounded-r-cell bg-primary"
        style={{ width: `${clamp(share * 100)}%` }}
      />
    </span>
  );
}

/** From the lowest to the highest score on a scale of 0 to 100, with a dot at the average. */
export function RangeBar({ lowest, average, highest }: { lowest: number; average: number; highest: number }) {
  return (
    <span aria-hidden className={TRACK}>
      <span
        className="absolute inset-y-0 rounded-full bg-muted-foreground"
        style={{ left: `${clamp(lowest)}%`, right: `${100 - clamp(highest)}%` }}
      />
      <span
        className="absolute top-1/2 size-4 -translate-1/2 rounded-full border-2 border-surface bg-primary"
        style={{ left: `${clamp(average)}%` }}
      />
    </span>
  );
}
