import "server-only";

import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";

import { registerPdfFonts } from "@/lib/pdf/fonts";
import { PaperFooter, paperStyles, PDF_COLORS, Watermark } from "@/lib/pdf/paper";

import type { SyllabusText } from "./text";

const styles = StyleSheet.create({
  university: { fontSize: 10, color: PDF_COLORS.muted },
  title: { fontSize: 18, fontWeight: 700, marginTop: 2, paddingBottom: 10, borderBottomWidth: 1.5 },
  identity: { flexDirection: "row", flexWrap: "wrap", marginTop: 12 },
  field: { width: "50%", marginBottom: 8, paddingRight: 12 },
  label: { fontSize: 8, color: PDF_COLORS.muted, marginBottom: 2 },
  strong: { fontWeight: 700 },
  heading: { fontSize: 12, fontWeight: 700, marginTop: 12, marginBottom: 4 },
  text: { fontSize: 10, lineHeight: 1.4 },
  item: { flexDirection: "row", gap: 6, marginBottom: 2 },
  number: { width: 16, fontSize: 10, lineHeight: 1.4 },
  row: { flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: PDF_COLORS.line, paddingVertical: 5 },
  session: { width: 78, fontSize: 9, lineHeight: 1.4 },
  cell: { flex: 1, fontSize: 9, lineHeight: 1.4 },
});

/** The RPS on paper, with the same words as the page. */
export function renderSyllabusPdf(text: SyllabusText): Promise<Buffer> {
  registerPdfFonts();
  const list = (items: readonly string[]) =>
    items.map((item, index) => (
      <View key={index} style={styles.item} wrap={false}>
        <Text style={styles.number}>{`${index + 1}.`}</Text>
        <Text style={[styles.text, { flex: 1 }]}>{item}</Text>
      </View>
    ));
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
        {text.description ? (
          <>
            <Text style={styles.heading}>{text.headings.description}</Text>
            <Text style={styles.text}>{text.description}</Text>
          </>
        ) : null}
        {text.outcomes.length > 0 ? (
          <>
            <Text style={styles.heading}>{text.headings.outcomes}</Text>
            {list(text.outcomes)}
          </>
        ) : null}
        <Text style={styles.heading}>{text.headings.weights}</Text>
        <Text style={styles.text}>{text.weights}</Text>
        <Text style={styles.heading} minPresenceAhead={60}>
          {text.headings.plan}
        </Text>
        <View style={[styles.row, styles.strong]}>
          <Text style={styles.session}>{text.columns.session}</Text>
          <Text style={styles.cell}>{text.columns.topic}</Text>
          <Text style={styles.cell}>{text.columns.goal}</Text>
          <Text style={styles.cell}>{text.columns.activity}</Text>
        </View>
        {text.rows.map((row) => (
          <View key={row.id} style={styles.row} wrap={false}>
            <Text style={[styles.session, styles.strong]}>{row.session}</Text>
            <Text style={styles.cell}>{row.topic}</Text>
            <Text style={styles.cell}>{row.goal}</Text>
            <Text style={styles.cell}>{row.activity}</Text>
          </View>
        ))}
        {text.readings.length > 0 ? (
          <>
            <Text style={styles.heading} minPresenceAhead={30}>
              {text.headings.readings}
            </Text>
            {list(text.readings)}
          </>
        ) : null}
        <PaperFooter>{text.footer}</PaperFooter>
      </Page>
    </Document>,
  );
}
