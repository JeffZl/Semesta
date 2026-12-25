import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { StatusBadge } from "@/components/status-badge";
import { TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";

import type { Deadline } from "./deadlines";
import type { ScheduleRole } from "./types";

/** What is due on one day. */
export function DeadlineList({ role, deadlines }: { role: ScheduleRole; deadlines: readonly Deadline[] }) {
  const t = useTranslations("schedule.deadlines");
  const format = useFormatter();
  const locale = useLocale();
  if (deadlines.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-bold">{t("title")}</h3>
      <ul className="divide-y rounded-md border bg-surface">
        {deadlines.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <Link
                href={`/${role}/classes/${item.classId}/assignments/${item.id}`}
                className="inline-flex min-h-11 min-w-11 items-center font-medium [overflow-wrap:anywhere] underline-offset-4 hover:underline"
              >
                {item.title}
              </Link>
              <p className="text-sm text-muted-foreground tabular-nums">
                {localized(item.course, locale)}
                <span className="block">{t("one", { time: format.dateTime(new Date(item.dueAt), TIME) })}</span>
              </p>
            </div>
            {item.state ? (
              <div>
                <StatusBadge status={`assignment.${item.state}`} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
