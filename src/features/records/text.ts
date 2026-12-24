import "server-only";

import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { FULL_DATE } from "@/i18n/formats";
import { localized } from "@/i18n/localized";

import type { Result, StudentRecord } from "./queries";

export type PaperKind = "khs" | "transcript";
type Semester = StudentRecord["semesters"][number];

/** The words and numbers of a paper. The page and the PDF both use it, so they always match. */
export async function paperText(kind: PaperKind, record: StudentRecord, semester: Semester | undefined) {
  const t = await getTranslations("grades");
  const names = await getTranslations("semester");
  const locale = await getLocale();
  const format = await getFormatter();
  const gpa = (value: number | null) =>
    value === null ? "-" : format.number(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const points = (value: number) => format.number(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const semesterName = ({ term, year }: Pick<Result, "term" | "year">) =>
    names("name", { term: names(`terms.${term}`), year });
  const toRow = (result: Result) => ({
    id: `${result.courseId}-${result.semesterId}`,
    code: result.code,
    course: localized(result.name, locale),
    sks: format.number(result.sks),
    letter: result.letter,
    points: points(result.points),
    total: points(result.sks * result.points),
  });

  const { student } = record;
  const best = new Set(record.best);
  const parts =
    kind === "khs"
      ? semester
        ? [
            {
              id: semester.id,
              title: null,
              rows: [
                ...semester.results.map(toRow),
                ...semester.inProgress.map((item) => ({
                  id: `${item.courseId}-${item.semesterId}`,
                  code: item.code,
                  course: localized(item.name, locale),
                  sks: format.number(item.sks),
                  letter: t("inProgress"),
                  points: "-",
                  total: "-",
                })),
              ],
            },
          ]
        : []
      : record.semesters
          .toReversed()
          // Only the best attempt at each course, in the semester it was earned.
          .map(({ id, results }) => ({ id, results: results.filter((result) => best.has(result)) }))
          .filter(({ results }) => results.length > 0)
          .map(({ id, results }) => ({ id, title: semesterName(results[0]!), rows: results.map(toRow) }));

  return {
    language: locale,
    university: t("paper.university"),
    title: t(`paper.${kind}`),
    watermark: t("paper.watermark"),
    note: t("paper.note"),
    footer: t("paper.footer", { date: format.dateTime(new Date(), FULL_DATE) }),
    identity: [
      [t("paper.name"), student.name],
      [t("paper.nim"), student.nim],
      [t("paper.program"), `${localized(student.program, locale)} (${student.degree})`],
      [t("paper.faculty"), localized(student.faculty, locale)],
      ...(student.advisor ? [[t("paper.advisor"), student.advisor]] : []),
      ...(kind === "khs" && semester ? [[t("paper.semester"), semesterName(semester)]] : []),
    ].map(([label, value]) => ({ label: label!, value: value! })),
    columns: {
      code: t("columns.code"),
      course: t("columns.course"),
      sks: t("columns.sks"),
      letter: t("columns.letter"),
      points: t("columns.points"),
      total: t("columns.total"),
    },
    parts,
    totals: (kind === "khs" && semester
      ? [
          [t("sksTaken"), format.number(semester.sks)],
          [t("sksPassed"), format.number(semester.passedSks)],
          [t("ips"), gpa(semester.gpa)],
          [t("ipkThen"), gpa(semester.cumulativeGpa)],
        ]
      : [
          [t("sksPassed"), format.number(record.passed)],
          [t("ipk"), gpa(record.ipk)],
        ]
    ).map(([label, value]) => ({ label: label!, value: value! })),
  };
}
export type PaperText = Awaited<ReturnType<typeof paperText>>;
