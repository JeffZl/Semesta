import "server-only";

import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import type { TablePaper } from "@/components/paper-sheet";
import type { StudentRecord } from "@/features/records/queries";
import { FULL_DATE, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { atJakarta } from "@/lib/academic/dates";
import type { Term } from "@/lib/academic/semester";

import { weekdayDate } from "./meeting-time";
import type { OfferedClass, SavedKrs } from "./types";

type Input = {
  student: StudentRecord["student"];
  semester: { term: Term; academic_year: string };
  krs: SavedKrs | null;
  offer: readonly OfferedClass[];
};

/** Any day. Only the time is shown. */
const A_DAY = "2024-01-01";

/** The KRS as a paper, in the reader's language. Null until the dosen wali has approved it. */
export async function krsPaper({ student, semester, krs, offer }: Input): Promise<TablePaper | null> {
  if (krs?.status !== "approved") return null;
  const t = await getTranslations("krs");
  const grades = await getTranslations("grades");
  const names = await getTranslations("semester");
  const locale = await getLocale();
  const format = await getFormatter();
  const time = (value: string) => format.dateTime(atJakarta(A_DAY, value), TIME);
  const classes = offer.filter(({ id }) => krs.classIds.includes(id));

  return {
    language: locale,
    university: grades("paper.university"),
    title: t("paper.title"),
    watermark: grades("paper.watermark"),
    note: grades("paper.note"),
    footer: grades("paper.footer", { date: format.dateTime(new Date(), FULL_DATE) }),
    identity: [
      { label: grades("paper.name"), value: student.name },
      { label: grades("paper.nim"), value: student.nim },
      { label: grades("paper.program"), value: `${localized(student.program, locale)} (${student.degree})` },
      { label: grades("paper.faculty"), value: localized(student.faculty, locale) },
      {
        label: grades("paper.semester"),
        value: names("name", { term: names(`terms.${semester.term}`), year: semester.academic_year }),
      },
      ...(student.advisor ? [{ label: grades("paper.advisor"), value: student.advisor }] : []),
      ...(krs.reviewedAt
        ? [{ label: t("paper.approvedOn"), value: format.dateTime(new Date(krs.reviewedAt), FULL_DATE) }]
        : []),
    ],
    columns: [
      { key: "course", label: t("columns.course"), isWide: true },
      { key: "class", label: t("columns.class") },
      { key: "time", label: t("columns.time"), isWide: true },
      { key: "room", label: t("paper.room"), isMedium: true },
      { key: "sks", label: t("columns.sks"), isNumber: true },
    ],
    rows: classes.map((row) => ({
      id: row.id,
      cells: {
        course: localized(row.name, locale),
        class: `${row.code} ${row.section}`,
        time:
          row.meetings
            .map(({ weekday, startTime, endTime }) =>
              t("meeting", {
                day: format.dateTime(weekdayDate(weekday), { weekday: "long" }),
                start: time(startTime),
                end: time(endTime),
              }),
            )
            .join("\n") || t("noWeeklyTime"),
        room: row.room ?? "-",
        sks: format.number(row.sks),
      },
    })),
    totals: [{ label: t("paper.total"), value: format.number(classes.reduce((sum, { sks }) => sum + sks, 0)) }],
  };
}
