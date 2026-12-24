/** How many notifications are unread. The link around it says the same to screen readers. */
export function UnreadMark({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span
      aria-hidden
      className="absolute top-0 right-0 flex h-5 min-w-5 items-center justify-center rounded-md bg-primary px-1 text-xs font-bold text-primary-foreground tabular-nums"
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}
