import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { SHORT_DATE, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";

import type { Change, GradeParts } from "./queries";

const PARTS = ["assignment", "uts", "uas"] as const satisfies readonly (keyof GradeParts)[];

/** Who changed what, for whom, and why. */
export async function ChangeTable({ changes }: { changes: Change[] }) {
  const t = await getTranslations("history");
  const nav = await getTranslations("nav.items");
  const admin = await getTranslations("admin");
  const format = await getFormatter();
  const locale = await getLocale();
  const detail = await getDetailText();
  return (
    <DataTable
      label={nav("history.label")}
      rows={changes}
      rowKey={({ id }) => id}
      columns={[
        {
          key: "change",
          label: t("columns.change"),
          isTitle: true,
          cell: (row) => (
            <>
              {t(`actions.${row.action}`)}
              {detail(row).map((line) => (
                <span key={line} className="block text-sm font-normal tabular-nums">
                  {line}
                </span>
              ))}
              {row.reason ? (
                <span className="block text-sm font-normal text-muted-foreground">
                  {t("reason", { reason: row.reason })}
                </span>
              ) : null}
            </>
          ),
        },
        { key: "student", label: t("columns.student"), cell: (row) => row.student ?? t("everyone") },
        {
          key: "class",
          label: admin("columns.class"),
          cell: (row) =>
            row.section ? (
              // Whole words, because this column is narrow on a tablet.
              <span className="[overflow-wrap:break-word]">
                {admin("className", { course: localized(row.course, locale), section: row.section })}
                {row.session === null ? null : (
                  <span className="block text-sm text-muted-foreground">
                    {admin("sessionName", { number: row.session })}
                  </span>
                )}
              </span>
            ) : (
              nav("thesis.label")
            ),
        },
        { key: "actor", label: t("columns.actor"), isExtra: true, cell: (row) => row.actor },
        {
          key: "time",
          label: t("columns.time"),
          cell: (row) => (
            <span className="whitespace-nowrap tabular-nums">
              {format.dateTime(new Date(row.at), SHORT_DATE)}
              <span className="block text-sm text-muted-foreground">{format.dateTime(new Date(row.at), TIME)}</span>
            </span>
          ),
        },
      ]}
    />
  );
}

/** The old and the new value, one line for each part that changed. */
async function getDetailText() {
  const t = await getTranslations("history");
  const status = await getTranslations("status.attendance");
  const columns = await getTranslations("grades.columns");
  const book = await getTranslations("grades.book");
  const format = await getFormatter();
  const score = (value: number | null) => (value === null ? t("blank") : format.number(value));
  return ({ detail }: Change): string[] => {
    if (detail.kind === "attendance") {
      return [
        t("fromTo", {
          before: detail.before ? status(detail.before) : t("unrecorded"),
          after: status(detail.after),
        }),
      ];
    }
    if (detail.kind === "grade") {
      return PARTS.filter((part) => detail.before[part] !== detail.after[part]).map((part) =>
        t("partFromTo", {
          part: book(part),
          before: score(detail.before[part]),
          after: score(detail.after[part]),
        }),
      );
    }
    return detail.kind === "letter" ? [`${columns("letter")}: ${detail.letter}`] : [];
  };
}
