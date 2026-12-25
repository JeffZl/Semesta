import "server-only";

import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { FULL_DATE } from "@/i18n/formats";
import { localized } from "@/i18n/localized";

import type { Syllabus, SyllabusContent } from "./queries";

/** The words of an RPS in the reader's language, for the page and the PDF. What the lecturer wrote stays as it is. */
export async function syllabusText(syllabus: Syllabus, content: SyllabusContent) {
  const t = await getTranslations("syllabus");
  const learning = await getTranslations("learning");
  const schedule = await getTranslations("schedule");
  const semester = await getTranslations("semester");
  const grades = await getTranslations("grades");
  const format = await getFormatter();
  const locale = await getLocale();
  return {
    language: locale,
    university: grades("paper.university"),
    title: t("title"),
    watermark: grades("paper.watermark"),
    footer: grades("paper.footer", { date: format.dateTime(new Date(), FULL_DATE) }),
    identity: [
      { label: t("course"), value: `${syllabus.code} ${localized(syllabus.name, locale)}` },
      { label: t("class"), value: t("classValue", { section: syllabus.section, sks: syllabus.sks }) },
      { label: grades("paper.program"), value: localized(syllabus.program, locale) },
      {
        label: grades("paper.semester"),
        value: semester("name", { term: semester(`terms.${syllabus.term}`), year: syllabus.year }),
      },
      { label: t("lecturer"), value: syllabus.lecturerName },
      { label: t("updated"), value: format.dateTime(new Date(content.updatedAt), FULL_DATE) },
    ],
    headings: {
      description: t("description"),
      outcomes: t("outcomes"),
      weights: t("weights"),
      plan: t("plan"),
      readings: t("readings"),
    },
    description: content.description,
    outcomes: content.outcomes,
    readings: content.readings,
    weights: t("weightsLine", syllabus.weights),
    columns: { session: t("session"), topic: t("topic"), goal: t("goal"), activity: t("activity") },
    rows: content.sessions.map(({ number, type, topic, goal, activity }) => ({
      id: String(number),
      isExam: type !== "lecture",
      session: type === "lecture" ? learning("session", { number }) : schedule(`type.${type}`),
      topic,
      goal,
      activity,
    })),
  };
}
export type SyllabusText = Awaited<ReturnType<typeof syllabusText>>;
