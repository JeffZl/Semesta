import { useFormatter, useLocale, useTranslations } from "next-intl";

import { FULL_DATE } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { atJakarta } from "@/lib/academic/dates";
import { cn } from "@/lib/utils";

import { KINDS } from "./kinds";
import type { CalendarItem } from "./queries";

type Props = { item: CalendarItem; note?: React.ReactNode; isMuted?: boolean };

/** One date or period: icon, title, dates, and the kind in words. */
export function CalendarEntry({ item, note, isMuted = false }: Props) {
  const t = useTranslations("calendar");
  const format = useFormatter();
  const locale = useLocale();
  const { icon: Icon, text } = KINDS[item.kind];

  return (
    <div className="flex min-w-0 gap-3">
      <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", isMuted ? "text-muted-foreground" : text)} />
      <div className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
        <p className={cn("font-medium", isMuted && "text-muted-foreground")}>{localized(item.title, locale)}</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {format.dateTimeRange(atJakarta(item.startsOn, "12:00"), atJakarta(item.endsOn, "12:00"), FULL_DATE)}
        </p>
        <p className={cn("text-sm", isMuted ? "text-muted-foreground" : text)}>{t(`kinds.${item.kind}`)}</p>
        {note ? <p className="text-sm font-medium">{note}</p> : null}
      </div>
    </div>
  );
}
