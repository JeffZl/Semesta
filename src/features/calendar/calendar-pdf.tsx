import "server-only";

import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";

import { PDF_FONTS, registerPdfFonts } from "@/lib/pdf/fonts";

/** Paper is always light, so these are the light theme's colors. */
const INK = "#1c1917";
const MUTED = "#57534e";
const LINE = "#e7e5e4";

const styles = StyleSheet.create({
  page: { padding: 40, paddingBottom: 56, fontFamily: PDF_FONTS, fontSize: 10, color: INK },
  title: { fontSize: 20, fontWeight: 700, marginBottom: 4 },
  subtitle: { fontSize: 12, color: MUTED, marginBottom: 20 },
  row: { flexDirection: "row", gap: 12, borderTopWidth: 1, borderTopColor: LINE, paddingVertical: 7 },
  head: { fontWeight: 700 },
  // Set here and not on the page, where it would hide the footer and push the title into the next line.
  dates: { width: 170, fontSize: 10, lineHeight: 1.4 },
  name: { flex: 1, fontSize: 10, lineHeight: 1.4 },
  kind: { width: 120, color: MUTED, fontSize: 10, lineHeight: 1.4 },
  footer: {
    position: "absolute",
    bottom: 28,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: MUTED,
  },
});

export type CalendarPdfText = {
  title: string;
  semester: string;
  language: string;
  columns: { dates: string; name: string; kind: string };
  rows: { id: string; dates: string; name: string; kind: string }[];
  empty: string;
  footer: string;
};

export function renderCalendarPdf(text: CalendarPdfText): Promise<Buffer> {
  registerPdfFonts();
  return renderToBuffer(
    <Document title={`${text.title}, ${text.semester}`} language={text.language}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>{text.title}</Text>
        <Text style={styles.subtitle}>{text.semester}</Text>
        <View style={[styles.row, styles.head]} fixed>
          <Text style={styles.dates}>{text.columns.dates}</Text>
          <Text style={styles.name}>{text.columns.name}</Text>
          <Text style={[styles.kind, { color: INK }]}>{text.columns.kind}</Text>
        </View>
        {text.rows.length === 0 ? <Text style={styles.row}>{text.empty}</Text> : null}
        {text.rows.map((row) => (
          <View key={row.id} style={styles.row} wrap={false}>
            <Text style={styles.dates}>{row.dates}</Text>
            <Text style={styles.name}>{row.name}</Text>
            <Text style={styles.kind}>{row.kind}</Text>
          </View>
        ))}
        <View style={styles.footer} fixed>
          <Text>{text.footer}</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>,
  );
}
