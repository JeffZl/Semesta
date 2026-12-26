import { useLocale, useTranslations } from "next-intl";

import { DataTable } from "@/components/data-table";
import { localized } from "@/i18n/localized";
import type { Attempt } from "@/lib/academic/grades";
import { courseStanding } from "@/lib/academic/krs";

import { MeetingTime } from "./meeting-time";
import { MiniWeekGrid } from "./mini-week-grid";
import type { OfferedClass } from "./types";

type Props = { classes: readonly OfferedClass[]; attempts: readonly Attempt[] };

/** The classes of a KRS that can no longer be changed here, with the week next to it. */
export function ChosenClasses({ classes, attempts }: Props) {
  const t = useTranslations("krs");
  const locale = useLocale();
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
      <div className="flex min-w-0 flex-col gap-3">
        <DataTable
          label={t("columns.course")}
          rows={classes}
          rowKey={(row) => row.id}
          columns={[
            { key: "course", label: t("columns.course"), isTitle: true, cell: (row) => localized(row.name, locale) },
            {
              key: "class",
              label: t("columns.class"),
              cell: (row) => <span className="whitespace-nowrap">{`${row.code} ${row.section}`}</span>,
            },
            { key: "time", label: t("columns.time"), cell: (row) => <MeetingTime meetings={row.meetings} /> },
            { key: "kind", label: t("columns.kind"), cell: (row) => t(`kind.${courseStanding(row, attempts)}`) },
            { key: "sks", label: t("columns.sks"), isNumber: true, cell: (row) => row.sks },
          ]}
        />
        <p className="text-right font-bold tabular-nums">
          {t("review.total", { sks: classes.reduce((sum, { sks }) => sum + sks, 0) })}
        </p>
      </div>
      <MiniWeekGrid classes={classes} />
    </div>
  );
}
