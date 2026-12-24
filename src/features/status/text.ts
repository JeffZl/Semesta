import "server-only";

import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import type { TablePaper } from "@/components/paper-sheet";
import { FULL_DATE, GPA } from "@/i18n/formats";
import { localized } from "@/i18n/localized";

import type { StatusHistory } from "./queries";

/** Status Kuliah as a paper, in the reader's language. */
export async function statusPaper({ student, passed, ipk, rows }: StatusHistory): Promise<TablePaper> {
  const t = await getTranslations("studentStatus");
  const grades = await getTranslations("grades");
  const names = await getTranslations("semester");
  const status = await getTranslations("status.student");
  const locale = await getLocale();
  const format = await getFormatter();
  const gpa = (value: number | null) => (value === null ? "-" : format.number(value, GPA));

  return {
    language: locale,
    university: grades("paper.university"),
    title: t("title"),
    watermark: grades("paper.watermark"),
    note: grades("paper.note"),
    footer: grades("paper.footer", { date: format.dateTime(new Date(), FULL_DATE) }),
    identity: [
      { label: grades("paper.name"), value: student.name },
      { label: grades("paper.nim"), value: student.nim },
      { label: grades("paper.program"), value: `${localized(student.program, locale)} (${student.degree})` },
      { label: grades("paper.faculty"), value: localized(student.faculty, locale) },
    ],
    columns: [
      { key: "semester", label: t("columns.semester"), isWide: true },
      { key: "status", label: t("columns.status") },
      { key: "taken", label: t("columns.taken"), isNumber: true },
      { key: "passed", label: t("columns.passed"), isNumber: true },
      { key: "ips", label: "IPS", isNumber: true },
      { key: "ipk", label: "IPK", isNumber: true },
    ],
    rows: rows.map((row) => ({
      id: row.id,
      cells: {
        semester: names("name", { term: names(`terms.${row.term}`), year: row.year }),
        status: status(row.status ?? "pending"),
        taken: format.number(row.sksTaken),
        // Nothing is passed or failed before there are grades.
        passed: row.ips === null ? "-" : format.number(row.sksPassed),
        ips: gpa(row.ips),
        ipk: gpa(row.ipk),
      },
    })),
    totals: [
      { label: grades("sksPassed"), value: format.number(passed) },
      { label: grades("ipk"), value: gpa(ipk) },
    ],
  };
}
