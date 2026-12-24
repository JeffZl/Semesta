import "server-only";

import { Document, Page, Path, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { encodeQR } from "qr";

import { FULL_DATE } from "@/i18n/formats";
import { HTML_LANG } from "@/i18n/locales";
import { showCertificateCode } from "@/lib/academic/events";
import { registerPdfFonts } from "@/lib/pdf/fonts";
import { paperStyles, PDF_COLORS } from "@/lib/pdf/paper";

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

/** One landscape page. The QR code opens the public page that says whether the paper is real. */
export async function renderCertificate(certificate: Certificate, origin: string): Promise<Buffer> {
  registerPdfFonts();
  const t = await getTranslations("events.certificate");
  const kinds = await getTranslations("events.kinds");
  const papers = await getTranslations("grades.paper");
  const format = await getFormatter();
  const language = HTML_LANG[await getLocale()];
  const date = (moment: Date) => format.dateTime(moment, FULL_DATE);
  // The library always adds a border. The empty paper around the code already does that job.
  const modules = encodeQR(`${origin}/verify/${certificate.code}`, "raw", { border: 1, ecc: "medium" })
    .slice(1, -1)
    .map((row) => row.slice(1, -1));
  const path = modules.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? [`M${x} ${y}h1v1h-1z`] : []))).join("");

  return renderToBuffer(
    <Document title={t("title")} language={language}>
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
          <Text style={styles.title}>{t("title")}</Text>
        </View>
        <View>
          <Text style={styles.label}>{t("givenTo")}</Text>
          <Text style={styles.name}>{certificate.name}</Text>
          <Text style={styles.label}>{t("attended", { kind: kinds(certificate.kind) })}</Text>
          <Text style={styles.event}>{certificate.title}</Text>
          <Text style={styles.detail}>{date(new Date(certificate.startsAt))}</Text>
          <Text style={styles.detail}>{certificate.location}</Text>
        </View>
        <View style={styles.bottom}>
          <View style={styles.check}>
            <Svg width={72} height={72} viewBox={`0 0 ${modules.length} ${modules.length}`}>
              <Path d={path} fill="#000000" />
            </Svg>
            <View>
              <Text style={styles.small}>{t("codeLabel")}</Text>
              <Text style={styles.code}>{showCertificateCode(certificate.code)}</Text>
              <Text style={styles.small}>{t("checkAt", { address: `${origin}/verify` })}</Text>
            </View>
          </View>
          <Text style={styles.small}>{papers("footer", { date: date(new Date()) })}</Text>
        </View>
      </Page>
    </Document>,
  );
}
