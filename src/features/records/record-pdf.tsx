import "server-only";

import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";

import { registerPdfFonts } from "@/lib/pdf/fonts";
import { PaperFooter, paperStyles, PDF_COLORS, Watermark } from "@/lib/pdf/paper";

import type { PaperText } from "./text";

const styles = StyleSheet.create({
  university: { fontSize: 10, color: PDF_COLORS.muted },
  title: { fontSize: 18, fontWeight: 700, marginTop: 2, paddingBottom: 10, borderBottomWidth: 1.5 },
  identity: { flexDirection: "row", flexWrap: "wrap", marginTop: 12, marginBottom: 8 },
  field: { width: "50%", marginBottom: 8, paddingRight: 12 },
  label: { fontSize: 8, color: PDF_COLORS.muted, marginBottom: 2 },
  strong: { fontWeight: 700 },
  partTitle: { fontWeight: 700, fontSize: 11, marginTop: 12, marginBottom: 2 },
  row: { flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: PDF_COLORS.line, paddingVertical: 5 },
  code: { width: 50 },
  course: { flex: 1 },
  number: { width: 62, textAlign: "right" },
  totals: { marginTop: 14, borderTopWidth: 1.5, paddingTop: 8 },
  total: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
});

export function renderRecordPdf(text: PaperText): Promise<Buffer> {
  registerPdfFonts();
  const { columns } = text;
  return renderToBuffer(
    <Document title={text.title} language={text.language}>
      <Page size="A4" style={paperStyles.page}>
        <Watermark>{text.watermark}</Watermark>
        <Text style={styles.university}>{text.university}</Text>
        <Text style={styles.title}>{text.title}</Text>
        <View style={styles.identity}>
          {text.identity.map(({ label, value }) => (
            <View key={label} style={styles.field}>
              <Text style={styles.label}>{label}</Text>
              <Text style={styles.strong}>{value}</Text>
            </View>
          ))}
        </View>
        {text.parts.map((part) => (
          <View key={part.id}>
            {part.title ? (
              <Text style={styles.partTitle} minPresenceAhead={60}>
                {part.title}
              </Text>
            ) : null}
            <View style={[styles.row, styles.strong]} minPresenceAhead={40}>
              <Text style={styles.code}>{columns.code}</Text>
              <Text style={styles.course}>{columns.course}</Text>
              <Text style={styles.number}>{columns.sks}</Text>
              <Text style={styles.number}>{columns.letter}</Text>
              <Text style={styles.number}>{columns.points}</Text>
              <Text style={styles.number}>{columns.total}</Text>
            </View>
            {part.rows.map((row) => (
              <View key={row.id} style={styles.row} wrap={false}>
                <Text style={styles.code}>{row.code}</Text>
                <Text style={styles.course}>{row.course}</Text>
                <Text style={styles.number}>{row.sks}</Text>
                <Text style={[styles.number, styles.strong]}>{row.letter}</Text>
                <Text style={styles.number}>{row.points}</Text>
                <Text style={styles.number}>{row.total}</Text>
              </View>
            ))}
          </View>
        ))}
        <View style={styles.totals} wrap={false}>
          {text.totals.map(({ label, value }) => (
            <View key={label} style={styles.total}>
              <Text>{label}</Text>
              <Text style={styles.strong}>{value}</Text>
            </View>
          ))}
        </View>
        <PaperFooter>{text.footer}</PaperFooter>
      </Page>
    </Document>,
  );
}
