import { useTranslations } from "next-intl";

import {
  isRecorded,
  summarizeRecorded,
  summarizeSessions,
  type SessionCell,
  type SessionState,
} from "@/lib/academic/session-strip";
import { cn } from "@/lib/utils";

const CELL_STYLE: Record<SessionState, string> = {
  present: "bg-present text-status-foreground",
  late: "bg-late text-status-foreground",
  excused: "bg-excused text-status-foreground",
  absent: "bg-absent text-status-foreground",
  recorded: "bg-muted-foreground",
  upcoming: "border bg-surface",
  unrecorded: "bg-border",
  cancelled: "border border-dashed border-muted-foreground bg-surface",
};

/** UTS and UAS are taller and a little wider, so their labels fit at 360 px. */
export const STRIP_GRID =
  "grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.5fr)_repeat(7,minmax(0,1fr))_minmax(0,1.5fr)] items-end gap-1";

/** Amber alone is too faint on white, so today also gets a dark line inside it. */
const TODAY_STYLE = "outline-2 outline-live ring-1 ring-inset ring-foreground";

const LEGEND_ORDER: readonly SessionState[] = [
  "present",
  "late",
  "excused",
  "absent",
  "recorded",
  "unrecorded",
  "cancelled",
  "upcoming",
];

type Props = {
  cells: readonly SessionCell[];
  size?: "small" | "large";
  className?: string;
};

export function SessionStrip({ cells, size = "small", className }: Props) {
  return size === "large" ? (
    <LargeStrip cells={cells} className={className} />
  ) : (
    <SmallStrip cells={cells} className={className} />
  );
}

function useSummary(cells: readonly SessionCell[]) {
  const t = useTranslations("sessionStrip");
  const totals = summarizeSessions(cells);
  if (cells.some((cell) => cell.state === "recorded")) return t("summaryRecorded", summarizeRecorded(cells));
  return totals.held === 0 ? t("summaryEmpty") : t("summary", totals);
}

function SmallStrip({ cells, className }: Omit<Props, "size">) {
  const summary = useSummary(cells);

  return (
    <div className={cn("flex max-w-80 flex-col gap-2", className)}>
      <div aria-hidden className={STRIP_GRID}>
        {cells.map((cell) => (
          <span
            key={cell.number}
            className={cn(
              "rounded-cell",
              cell.type === "lecture" ? "h-3" : "h-5",
              CELL_STYLE[cell.state],
              cell.isToday && TODAY_STYLE,
            )}
          />
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{summary}</p>
    </div>
  );
}

function LargeStrip({ cells, className }: Omit<Props, "size">) {
  const t = useTranslations("sessionStrip");
  const summary = useSummary(cells);
  const states = new Set(cells.map((cell) => cell.state));
  const hasToday = cells.some((cell) => cell.isToday);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <p className="font-medium">{summary}</p>
      <ol aria-label={t("label")} className={STRIP_GRID}>
        {cells.map((cell) => (
          <li key={cell.number} className="flex min-w-0 flex-col items-center gap-1">
            <span className="sr-only">
              {t(cell.isToday ? "sessionToday" : "session", {
                number: cell.number,
                state: t(`state.${cell.state}`),
              })}
            </span>
            <span
              aria-hidden
              className={cn(
                "flex w-full items-center justify-center rounded-cell text-xs font-bold md:text-sm",
                cell.type === "lecture" ? "h-8" : "h-11",
                CELL_STYLE[cell.state],
                cell.isToday && TODAY_STYLE,
              )}
            >
              {isRecorded(cell.state) ? t(`letter.${cell.state}`) : null}
            </span>
            <span
              aria-hidden
              className={cn(
                "text-xs whitespace-nowrap tabular-nums",
                cell.isToday ? "font-bold text-foreground" : "text-muted-foreground",
              )}
            >
              {cell.type === "lecture" ? cell.number : t(`exam.${cell.type}`)}
            </span>
          </li>
        ))}
      </ol>
      <ul aria-hidden className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {LEGEND_ORDER.filter((state) => states.has(state)).map((state) => (
          <li key={state} className="flex items-center gap-2">
            <Swatch className={CELL_STYLE[state]}>{isRecorded(state) ? t(`letter.${state}`) : null}</Swatch>
            {t(`state.${state}`)}
          </li>
        ))}
        {hasToday ? (
          <li className="flex items-center gap-2">
            <Swatch className={cn("bg-surface", TODAY_STYLE)} />
            {t("today")}
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function Swatch({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-cell text-xs font-bold", className)}>
      {children}
    </span>
  );
}
