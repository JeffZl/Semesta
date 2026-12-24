import { useTranslations } from "next-intl";

import { DataTable } from "@/components/data-table";
import { STRIP_GRID } from "@/components/session-strip";
import { cn } from "@/lib/utils";

import type { Analytics } from "./queries";

type Session = Analytics["sessions"][number];

const STATUSES = ["absent", "excused", "late", "present"] as const;
const FILL = { present: "bg-present", late: "bg-late", excused: "bg-excused", absent: "bg-absent" } as const;
/** Below this share a letter does not fit inside its part. The table has every number. */
const LETTER_SHARE = 0.15;

const totalOf = (session: Session) => STATUSES.reduce((sum, status) => sum + session[status], 0);
const hereOf = (session: Session) => session.present + session.late;
const shareOf = (session: Session) => (totalOf(session) === 0 ? 0 : hereOf(session) / totalOf(session));

type Props = {
  /** All 16 sessions. The ones without a finished list stay empty, as in the strip above. */
  planned: readonly Pick<Session, "number" | "type">[];
  sessions: readonly Session[];
};

/** The session strip as a chart: one column per session, filled by how many students had each status. */
export function AttendanceChart({ planned, sessions }: Props) {
  const t = useTranslations("analytics");
  const strip = useTranslations("sessionStrip");
  const status = useTranslations("status.attendance");
  const nameOf = ({ type, number }: Session) =>
    type === "lecture" ? `${t("session")} ${number}` : strip(`exam.${type}`);
  const titleOf = (session: Session) =>
    `${nameOf(session)}: ${STATUSES.toReversed()
      .map((key) => `${status(key)} ${session[key]}`)
      .join(", ")}`;
  const counted = sessions.filter((session) => totalOf(session) > 0);
  if (counted.length === 0) return <p className="text-muted-foreground">{t("empty")}</p>;
  const worst = counted.reduce((a, b) => (shareOf(b) < shareOf(a) ? b : a));
  const best = counted.reduce((a, b) => (shareOf(b) > shareOf(a) ? b : a));

  return (
    <div className="flex flex-col gap-3">
      <p>
        {shareOf(worst) === shareOf(best)
          ? t("bySessionSame", { here: hereOf(worst), total: totalOf(worst) })
          : t("bySessionSummary", {
              session: nameOf(worst),
              here: hereOf(worst),
              total: totalOf(worst),
              best: nameOf(best),
              bestHere: hereOf(best),
              bestTotal: totalOf(best),
            })}
      </p>
      <div aria-hidden className="flex flex-col gap-3">
        <div className={STRIP_GRID}>
          {planned.map(({ number, type }) => {
            const session = counted.find((candidate) => candidate.number === number);
            return (
              <div key={number} className="flex min-w-0 flex-col items-center gap-1">
                {session ? (
                  <Column session={session} title={titleOf(session)} />
                ) : (
                  <span className="h-40 w-full rounded-cell border bg-surface" />
                )}
                <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  {type === "lecture" ? number : strip(`exam.${type}`)}
                </span>
              </div>
            );
          })}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
          {STATUSES.toReversed().map((key) => (
            <li key={key} className="flex items-center gap-2">
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-cell font-bold text-status-foreground",
                  FILL[key],
                )}
              >
                {strip(`letter.${key}`)}
              </span>
              {status(key)}
            </li>
          ))}
        </ul>
      </div>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
          {t("showTable")}
        </summary>
        <DataTable
          label={t("bySession")}
          rows={counted}
          rowKey={({ number }) => String(number)}
          columns={[
            { key: "session", label: t("session"), isTitle: true, cell: nameOf },
            ...STATUSES.toReversed().map((key) => ({
              key,
              label: status(key),
              isNumber: true,
              cell: (session: Session) => session[key],
            })),
          ]}
        />
      </details>
    </div>
  );
}

function Column({ session, title }: { session: Session; title: string }) {
  const strip = useTranslations("sessionStrip");
  return (
    <span title={title} className="flex h-40 w-full flex-col gap-0.5">
      {STATUSES.filter((key) => session[key] > 0).map((key) => (
        <span
          key={key}
          style={{ flexGrow: session[key] }}
          className={cn(
            "flex min-h-1 basis-0 items-center justify-center rounded-cell text-xs font-bold text-status-foreground",
            FILL[key],
          )}
        >
          {session[key] / totalOf(session) >= LETTER_SHARE ? strip(`letter.${key}`) : null}
        </span>
      ))}
    </span>
  );
}
