import "server-only";

import { Document, Page, Path, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { FULL_DATE } from "@/i18n/formats";
import { HTML_LANG } from "@/i18n/locales";
import { showCertificateCode } from "@/lib/academic/events";
import { registerPdfFonts } from "@/lib/pdf/fonts";
import { paperStyles, PDF_COLORS } from "@/lib/pdf/paper";
import { qrPath } from "@/lib/pdf/qr-path";

import type { Certificate } from "./queries";

const GREEN = "#14532d";
/** The session strip again: 16 cells, and the taller ones are the exams. */
const CELLS = Array.from({ length: 16 }, (_, index) => (index === 7 || index === 15 ? 26 : 18));

const styles = StyleSheet.create({
  page: { ...paperStyles.page, padding: 56, paddingBottom: 48, justifyContent: "space-between" },
  watermark: { ...paperStyles.watermark, top: 200 },
  strip: { flexDirection: "row", alignItems: "flex-end", gap: 4 },
  cell: { width: 14, borderRadius: 2, backgroundColor: GREEN },
  university: { fontSize: 11, color: PDF_COLORS.muted, marginTop: 14 },
  title: { fontSize: 28, fontWeight: 700, marginTop: 2 },
  label: { fontSize: 11, color: PDF_COLORS.muted },
  name: { fontSize: 26, fontWeight: 700, marginTop: 4, marginBottom: 16 },
  event: { fontSize: 17, fontWeight: 700, marginTop: 4, marginBottom: 6, maxWidth: 560 },
  detail: { fontSize: 11 },
  bottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 24 },
  check: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  code: { fontSize: 13, fontWeight: 700, marginVertical: 2 },
  small: { fontSize: 8, color: PDF_COLORS.muted },
});

type Paper = {
  /** Without one it is a certificate of attendance. */
  heading?: string;
  name: string;
  /** What it is for, such as "for attending the workshop", and its title. */
  reason: string;
  title: string;
  details: readonly string[];
  code: string;
  origin: string;
};

/** The certificate of an event. */
export async function renderCertificate(certificate: Certificate, origin: string): Promise<Buffer> {
  const t = await getTranslations("events.certificate");
  const kinds = await getTranslations("events.kinds");
  const format = await getFormatter();
  return renderPaper({
    name: certificate.name,
    reason: t("attended", { kind: kinds(certificate.kind) }),
    title: certificate.title,
    details: [format.dateTime(new Date(certificate.startsAt), FULL_DATE), certificate.location],
    code: certificate.code,
    origin,
  });
}

/** One landscape page. The QR code opens the public page that says whether the paper is real. */
export async function renderPaper({ heading, name, reason, title, details, code, origin }: Paper): Promise<Buffer> {
  registerPdfFonts();
  const t = await getTranslations("events.certificate");
  const papers = await getTranslations("grades.paper");
  const format = await getFormatter();
  const language = HTML_LANG[await getLocale()];
  const qr = qrPath(`${origin}/verify/${code}`);

  return renderToBuffer(
    <Document title={heading ?? t("title")} language={language}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <Text style={styles.watermark} fixed>
          {papers("watermark")}
        </Text>
        <View>
          <View style={styles.strip}>
            {CELLS.map((height, index) => (
              <View key={index} style={[styles.cell, { height }]} />
            ))}
          </View>
          <Text style={styles.university}>{papers("university")}</Text>
          <Text style={styles.title}>{heading ?? t("title")}</Text>
        </View>
        <View>
          <Text style={styles.label}>{t("givenTo")}</Text>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.label}>{reason}</Text>
          <Text style={styles.event}>{title}</Text>
          {details.map((detail) => (
            <Text key={detail} style={styles.detail}>
              {detail}
            </Text>
          ))}
        </View>
        <View style={styles.bottom}>
          <View style={styles.check}>
            <Svg width={72} height={72} viewBox={`0 0 ${qr.size} ${qr.size}`}>
              <Path d={qr.path} fill="#000000" />
            </Svg>
            <View>
              <Text style={styles.small}>{t("codeLabel")}</Text>
              <Text style={styles.code}>{showCertificateCode(code)}</Text>
              <Text style={styles.small}>{t("checkAt", { address: `${origin}/verify` })}</Text>
            </View>
          </View>
          <Text style={styles.small}>{papers("footer", { date: format.dateTime(new Date(), FULL_DATE) })}</Text>
        </View>
      </Page>
    </Document>,
  );
}
