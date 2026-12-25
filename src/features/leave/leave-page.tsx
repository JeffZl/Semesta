import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { useDayTime } from "@/features/learning/moment";
import { localized } from "@/i18n/localized";

import { getLeaveToReview, type LeaveToReview } from "./queries";
import { ReviewDialog } from "./review-dialog";

/** "Permohonan Izin": what waits for this lecturer, and what they decided last. */
export async function LeavePage() {
  const t = await getTranslations("leave");
  const [waiting, decided] = await Promise.all([getLeaveToReview(true), getLeaveToReview(false)]);
  return (
    <div className="flex max-w-200 flex-col gap-8">
      <h1 className="text-xl font-bold">{t("title")}</h1>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("waiting")}</h2>
        {waiting.length > 0 ? <List items={waiting} /> : <p className="text-muted-foreground">{t("empty")}</p>}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("decided")}</h2>
        {decided.length > 0 ? <List items={decided} /> : <p className="text-muted-foreground">{t("emptyDecided")}</p>}
      </section>
    </div>
  );
}

function List({ items }: { items: readonly LeaveToReview[] }) {
  const t = useTranslations("leave");
  const locale = useLocale();
  const dayTime = useDayTime();
  return (
    <ul className="divide-y rounded-md border bg-surface">
      {items.map((item) => {
        const line = t("line", {
          course: localized(item.course, locale),
          section: item.section,
          number: item.number,
        });
        return (
          <li key={item.id} className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-medium">
                  <Person name={item.studentName} />
                </h3>
                <p className="text-sm">{line}</p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {t("sessionAt", { time: dayTime(item.startsAt) })}
                  <span className="block">{t("sentAt", { time: dayTime(item.createdAt) })}</span>
                </p>
              </div>
              {item.status === "pending" ? null : <StatusBadge status={`leave.${item.status}`} />}
            </div>
            <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{item.reason}</p>
            {item.note ? (
              <p className="max-w-[70ch] text-sm [overflow-wrap:anywhere] text-muted-foreground">
                {t("note", { note: item.note })}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <a
                  href={`/api/files/leave/${item.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("openLetterOf", { name: item.studentName })}
                >
                  {t("openLetter")}
                </a>
              </Button>
              {item.status === "pending" ? (
                <>
                  <ReviewDialog requestId={item.id} name={item.studentName} line={line} decision="rejected" />
                  <ReviewDialog requestId={item.id} name={item.studentName} line={line} decision="approved" />
                </>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
