import "server-only";

import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import type { StudentRecord } from "@/features/records/queries";
import { FULL_DATE, GPA } from "@/i18n/formats";
import { HTML_LANG } from "@/i18n/locales";
import { localized } from "@/i18n/localized";
import { atJakarta } from "@/lib/academic/dates";
import { EVENT_POINTS } from "@/lib/academic/graduation";
import { registerPdfFonts } from "@/lib/pdf/fonts";
import { LetterCheck, LetterFacts, letterStyles } from "@/lib/pdf/letter";
import { PaperFooter, PDF_COLORS, Watermark } from "@/lib/pdf/paper";

import type { Portfolio } from "./portfolio";
import type { Registration } from "./queries";

const styles = StyleSheet.create({
  heading: { marginTop: 22, fontSize: 13, fontWeight: 700 },
  row: { flexDirection: "row", gap: 12, paddingVertical: 4, borderTopWidth: 1, borderTopColor: PDF_COLORS.line },
  name: { flex: 1 },
  kind: { width: 150, color: PDF_COLORS.muted },
  points: { width: 60, textAlign: "right" },
});

type Input = {
  student: StudentRecord["student"];
  decidedAt: string;
  result: NonNullable<Registration["result"]>;
  origin: string;
};

async function parts({ student, decidedAt, result, origin }: Input) {
  const t = await getTranslations("graduation");
  const papers = await getTranslations("grades.paper");
  const letters = await getTranslations("services.paper");
  const format = await getFormatter();
  const locale = await getLocale();
  const date = (moment: Date) => format.dateTime(moment, FULL_DATE);
  return {
    t,
    date,
    language: HTML_LANG[locale],
    decided: date(new Date(decidedAt)),
    university: papers("university"),
    watermark: papers("watermark"),
    identity: [
      [papers("name"), student.name],
      [papers("nim"), student.nim],
      [papers("program"), `${localized(student.program, locale)} (${student.degree})`],
      [papers("faculty"), localized(student.faculty, locale)],
    ] as const,
    study: [
      [t("checks.sks"), format.number(result.passedSks)],
      [t("checks.gpa"), format.number(result.gpa, GPA)],
      [t("predicate.title"), result.predicate ? t(`predicate.${result.predicate}`) : t("predicate.none")],
      [t("yudisium.length"), t("yudisium.semesters", { count: result.semesters })],
    ] as const,
    check: (
      <LetterCheck
        origin={origin}
        code={result.code}
        label={letters("codeLabel")}
        hint={t("paper.checkAt", { address: `${origin}/verify` })}
      />
    ),
    footer: <PaperFooter>{papers("footer", { date: date(new Date()) })}</PaperFooter>,
  };
}

/** Surat Keterangan Lulus. It says itself that it is not a diploma. */
export async function renderGraduationLetter(input: Input): Promise<Buffer> {
  registerPdfFonts();
  const { t, language, university, watermark, identity, study, decided, check, footer } = await parts(input);
  return renderToBuffer(
    <Document title={t("paper.letter.title")} language={language}>
      <Page size="A4" style={letterStyles.page}>
        <Watermark>{watermark}</Watermark>
        <View style={letterStyles.body}>
          <Text style={letterStyles.university}>{university}</Text>
          <Text style={letterStyles.title}>{t("paper.letter.title")}</Text>
          <Text style={letterStyles.text}>{t("paper.letter.opening")}</Text>
          <LetterFacts facts={identity} />
          <Text style={letterStyles.text}>{t("paper.letter.statement", { date: decided })}</Text>
          <LetterFacts facts={study} />
          <Text style={letterStyles.text}>{t("paper.letter.note")}</Text>
          {check}
        </View>
        {footer}
      </Page>
    </Document>,
  );
}

/** SKPI: the results, the thesis, and everything outside the courses. */
export async function renderSkpi(input: Input & { portfolio: Portfolio }): Promise<Buffer> {
  registerPdfFonts();
  const { t, date, language, university, watermark, identity, study, decided, check, footer } = await parts(input);
  const { thesis, practices, activities, points } = input.portfolio;
  const work = [
    ...(thesis ? [[t("paper.skpi.thesis"), thesis] as const] : []),
    ...(practices.length > 0 ? [[t("paper.skpi.practice"), practices.join("; ")] as const] : []),
  ];
  return renderToBuffer(
    <Document title={t("paper.skpi.title")} language={language}>
      <Page size="A4" style={letterStyles.page}>
        <Watermark>{watermark}</Watermark>
        <View style={letterStyles.body}>
          <Text style={letterStyles.university}>{university}</Text>
          <Text style={letterStyles.title}>{t("paper.skpi.title")}</Text>
          <Text style={styles.heading}>{t("paper.skpi.identity")}</Text>
          <LetterFacts facts={[...identity, [t("yudisium.date"), decided]]} />
          <Text style={styles.heading}>{t("paper.skpi.study")}</Text>
          <LetterFacts facts={study} />
          {work.length > 0 ? (
            <>
              <Text style={styles.heading}>{t("paper.skpi.work")}</Text>
              <LetterFacts facts={work} />
            </>
          ) : null}
          <Text style={[styles.heading, { marginBottom: 8 }]}>{t("paper.skpi.activities")}</Text>
          {activities.map((activity) => (
            <View key={activity.id} style={styles.row} wrap={false}>
              <Text style={styles.name}>{activity.title}</Text>
              <Text style={styles.kind}>
                {activity.kind === "event" ? t("paper.skpi.event") : t(`points.kinds.${activity.kind}`)}
                {"\n"}
                {date(atJakarta(activity.on, "12:00"))}
              </Text>
              <Text style={styles.points}>
                {t("paper.skpi.points", { points: activity.kind === "event" ? EVENT_POINTS : activity.points })}
              </Text>
            </View>
          ))}
          <View style={styles.row} wrap={false}>
            <Text style={[styles.name, { fontWeight: 700 }]}>{t("paper.skpi.total")}</Text>
            <Text style={[styles.points, { fontWeight: 700 }]}>{t("paper.skpi.points", { points })}</Text>
          </View>
          {check}
        </View>
        {footer}
      </Page>
    </Document>,
  );
}
