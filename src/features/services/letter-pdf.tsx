import "server-only";

import { Document, Page, renderToBuffer, Text, View } from "@react-pdf/renderer";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import type { StudentRecord } from "@/features/records/queries";
import { FULL_DATE } from "@/i18n/formats";
import { HTML_LANG } from "@/i18n/locales";
import { localized } from "@/i18n/localized";
import { registerPdfFonts } from "@/lib/pdf/fonts";
import { LetterCheck, LetterFacts, letterStyles as styles } from "@/lib/pdf/letter";
import { PaperFooter, Watermark } from "@/lib/pdf/paper";

import { isIntroduction, type LetterKind } from "./kinds";
import type { ServiceRequest } from "./queries";

type Letter = Pick<ServiceRequest, "reason" | "year" | "term" | "recipient" | "recipientCity"> & {
  kind: LetterKind;
  code: string;
  decidedAt: string;
};

/** Surat keterangan aktif, or a letter that introduces the student to a place. The QR code opens the public page that says whether the paper is real. */
export async function renderLetter(letter: Letter, student: StudentRecord["student"], origin: string): Promise<Buffer> {
  registerPdfFonts();
  const t = await getTranslations("services.paper");
  const own = await getTranslations(`services.${letter.kind}.paper`);
  const papers = await getTranslations("grades.paper");
  const names = await getTranslations("semester");
  const format = await getFormatter();
  const locale = await getLocale();
  const date = (moment: Date) => format.dateTime(moment, FULL_DATE);
  const semester = names("name", { term: names(`terms.${letter.term}`), year: letter.year });
  const facts = [
    [papers("name"), student.name],
    [papers("nim"), student.nim],
    [papers("program"), `${localized(student.program, locale)} (${student.degree})`],
    [papers("faculty"), localized(student.faculty, locale)],
  ] as const;
  return renderToBuffer(
    <Document title={own("title")} language={HTML_LANG[locale]}>
      <Page size="A4" style={styles.page}>
        <Watermark>{papers("watermark")}</Watermark>
        <View style={styles.body}>
          <Text style={styles.university}>{papers("university")}</Text>
          <Text style={styles.title}>{own("title")}</Text>
          {letter.recipient ? (
            <Text style={styles.text}>
              {t("to", { recipient: letter.recipient, city: letter.recipientCity ?? "" })}
            </Text>
          ) : null}
          <Text style={styles.text}>{own("opening")}</Text>
          <LetterFacts facts={facts} />
          <Text style={styles.text}>{own("statement", { semester })}</Text>
          <Text style={styles.text}>{t("purpose", { purpose: letter.reason })}</Text>
          {isIntroduction(letter.kind) ? <Text style={styles.text}>{t("thanks")}</Text> : null}
          <Text style={styles.text}>{t("issued", { date: date(new Date(letter.decidedAt)) })}</Text>
          <LetterCheck
            origin={origin}
            code={letter.code}
            label={t("codeLabel")}
            hint={t("checkAt", { address: `${origin}/verify` })}
          />
        </View>
        <PaperFooter>{papers("footer", { date: date(new Date()) })}</PaperFooter>
      </Page>
    </Document>,
  );
}
