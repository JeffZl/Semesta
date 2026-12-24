import { CalendarDays, Megaphone, PencilRuler, UsersRound } from "lucide-react";
import Image from "next/image";

import type { EventKind } from "@/lib/academic/events";
import { cn } from "@/lib/utils";

const ICONS = { seminar: Megaphone, workshop: PencilRuler, ukm: UsersRound } as const;

type Props = { url: string | null; kind: EventKind; sizes: string; className?: string; isFirst?: boolean };

/**
 * A poster is always 4 by 5. The title is always next to it as text, so it says nothing to screen readers.
 * An event without a poster gets a quiet sheet with the icon of its kind.
 */
export function Poster({ url, kind, sizes, className, isFirst = false }: Props) {
  const Icon = ICONS[kind] ?? CalendarDays;
  return (
    <div className={cn("relative aspect-4/5 shrink-0 overflow-hidden rounded-md border bg-surface", className)}>
      {url ? (
        <Image src={url} alt="" fill sizes={sizes} preload={isFirst} className="object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center">
          <Icon aria-hidden className="size-1/3 text-muted-foreground" strokeWidth={1.5} />
        </span>
      )}
    </div>
  );
}
