import "server-only";

import { Document, Page, Path, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import type { StudentRecord } from "@/features/records/queries";
import { FULL_DATE } from "@/i18n/formats";
import { HTML_LANG } from "@/i18n/locales";
import { localized } from "@/i18n/localized";
import { showCertificateCode } from "@/lib/academic/events";
import { registerPdfFonts } from "@/lib/pdf/fonts";
import { PaperFooter, paperStyles, PDF_COLORS, Watermark } from "@/lib/pdf/paper";
import { qrPath } from "@/lib/pdf/qr-path";

import { isIntroduction, type LetterKind } from "./kinds";
import type { ServiceRequest } from "./queries";

const styles = StyleSheet.create({
  page: { ...paperStyles.page, padding: 56, fontSize: 11, lineHeight: 1.6 },
  university: { fontSize: 11, color: PDF_COLORS.muted },
  title: { fontSize: 18, fontWeight: 700, marginTop: 2, paddingBottom: 12, borderBottomWidth: 1.5 },
  text: { marginTop: 20 },
  facts: { marginTop: 14, gap: 4 },
  fact: { flexDirection: "row" },
  label: { width: 130, color: PDF_COLORS.muted },
  value: { flex: 1, fontWeight: 700 },
  check: { flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: 40 },
  small: { fontSize: 8, color: PDF_COLORS.muted, lineHeight: 1.4 },
  code: { fontSize: 13, fontWeight: 700, marginVertical: 2 },
});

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
  const qr = qrPath(`${origin}/verify/${letter.code}`);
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
        <Text style={styles.university}>{papers("university")}</Text>
        <Text style={styles.title}>{own("title")}</Text>
        {letter.recipient ? (
          <Text style={styles.text}>{t("to", { recipient: letter.recipient, city: letter.recipientCity ?? "" })}</Text>
        ) : null}
        <Text style={styles.text}>{own("opening")}</Text>
        <View style={styles.facts}>
          {facts.map(([label, value]) => (
            <View key={label} style={styles.fact}>
              <Text style={styles.label}>{label}</Text>
              <Text style={styles.value}>{value}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.text}>{own("statement", { semester })}</Text>
        <Text style={styles.text}>{t("purpose", { purpose: letter.reason })}</Text>
        {isIntroduction(letter.kind) ? <Text style={styles.text}>{t("thanks")}</Text> : null}
        <Text style={styles.text}>{t("issued", { date: date(new Date(letter.decidedAt)) })}</Text>
        <View style={styles.check} wrap={false}>
          <Svg width={72} height={72} viewBox={`0 0 ${qr.size} ${qr.size}`}>
            <Path d={qr.path} fill="#000000" />
          </Svg>
          <View>
            <Text style={styles.small}>{t("codeLabel")}</Text>
            <Text style={styles.code}>{showCertificateCode(letter.code)}</Text>
            <Text style={styles.small}>{t("checkAt", { address: `${origin}/verify` })}</Text>
          </View>
        </View>
        <PaperFooter>{papers("footer", { date: date(new Date()) })}</PaperFooter>
      </Page>
    </Document>,
  );
}
