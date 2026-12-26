import "server-only";

import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import type { TablePaper } from "@/components/paper-sheet";
import type { StudentRecord } from "@/features/records/queries";
import { FULL_DATE, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";

import type { ExamType, OwnExam } from "./queries";
import type { Term } from "@/lib/academic/semester";

type Input = {
  type: ExamType;
  student: StudentRecord["student"];
  semester: { term: Term; academic_year: string };
  exams: readonly OwnExam[];
};

/** Kartu Ujian for UTS or UAS, in the reader's language. Null while there is nothing to sit. */
export async function examCard({ type, student, semester, exams }: Input): Promise<TablePaper | null> {
  const own = exams.filter((exam) => exam.type === type);
  if (own.length === 0) return null;
  const t = await getTranslations("exams");
  const grades = await getTranslations("grades");
  const names = await getTranslations("semester");
  const locale = await getLocale();
  const format = await getFormatter();
  const note = (exam: OwnExam) =>
    exam.isCancelled ? t("card.cancelled") : exam.canSit ? undefined : t("blocked", { absences: exam.absences });

  return {
    language: locale,
    university: grades("paper.university"),
    title: t(`card.${type}`),
    watermark: grades("paper.watermark"),
    note: grades("paper.note"),
    footer: grades("paper.footer", { date: format.dateTime(new Date(), FULL_DATE) }),
    identity: [
      { label: grades("paper.name"), value: student.name },
      { label: grades("paper.nim"), value: student.nim },
      { label: grades("paper.program"), value: `${localized(student.program, locale)} (${student.degree})` },
      {
        label: grades("paper.semester"),
        value: names("name", { term: names(`terms.${semester.term}`), year: semester.academic_year }),
      },
    ],
    columns: [
      { key: "course", label: t("course"), isWide: true },
      { key: "when", label: t("when"), isWide: true },
      { key: "room", label: t("room"), isMedium: true },
      { key: "seat", label: t("seat"), isNumber: true },
    ],
    rows: own.map((exam) => ({
      id: exam.id,
      cells: {
        course: t("classLine", { course: localized(exam.course, locale), section: exam.section }),
        when: [
          format.dateTime(new Date(exam.startsAt), { weekday: "long", ...FULL_DATE }),
          format.dateTimeRange(new Date(exam.startsAt), new Date(exam.endsAt), TIME),
        ].join("\n"),
        room: exam.room ?? "-",
        // Someone who cannot sit the exam has no use for a seat.
        seat: exam.canSit && !exam.isCancelled ? (exam.seat?.toString() ?? t("noSeat")) : "-",
      },
      note: note(exam),
    })),
    totals: [],
  };
}
