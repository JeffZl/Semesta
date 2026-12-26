import { cn } from "@/lib/utils";

/** The app icon: four cells of the session strip, with today's in amber. Always next to the name of the app. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="7" className="fill-brand" />
      <g className="fill-brand-foreground">
        <rect x="5" y="12" width="4.6" height="10" rx="1" />
        <rect x="10.8" y="12" width="4.6" height="10" rx="1" />
      </g>
      <rect x="16.6" y="8" width="4.6" height="14" rx="1" className="fill-live" />
      <rect
        x="23"
        y="12.6"
        width="3.4"
        height="8.8"
        rx="0.6"
        strokeWidth="1.2"
        className="fill-none stroke-brand-foreground"
      />
    </svg>
  );
}
