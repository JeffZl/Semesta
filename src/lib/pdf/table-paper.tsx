import "server-only";

import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";

import type { TablePaper } from "@/components/paper-sheet";

import { registerPdfFonts } from "./fonts";
import { PaperFooter, paperStyles, PDF_COLORS, Watermark } from "./paper";

const styles = StyleSheet.create({
  university: { fontSize: 10, color: PDF_COLORS.muted },
  title: { fontSize: 18, fontWeight: 700, marginTop: 2, paddingBottom: 10, borderBottomWidth: 1.5 },
  identity: { flexDirection: "row", flexWrap: "wrap", marginTop: 12, marginBottom: 8 },
  field: { width: "50%", marginBottom: 8, paddingRight: 12 },
  label: { fontSize: 8, color: PDF_COLORS.muted, marginBottom: 2 },
  note: { fontSize: 8, marginTop: 2 },
  strong: { fontWeight: 700 },
  line: { borderTopWidth: 1, borderTopColor: PDF_COLORS.line, paddingVertical: 5 },
  cells: { flexDirection: "row", gap: 8 },
  rowNote: { marginTop: 3, fontWeight: 700 },
  cell: { flex: 1 },
  medium: { flex: 1.5 },
  wide: { flex: 2.5 },
  number: { flex: 1, textAlign: "right" },
  totals: { marginTop: 14, borderTopWidth: 1.5, paddingTop: 8 },
  total: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
});

/** The same paper as `PaperSheet` on screen, as a PDF. */
export function renderTablePaper(paper: TablePaper): Promise<Buffer> {
  registerPdfFonts();
  const styleOf = (column: TablePaper["columns"][number]) =>
    column.isNumber ? styles.number : column.isWide ? styles.wide : column.isMedium ? styles.medium : styles.cell;
  return renderToBuffer(
    <Document title={paper.title} language={paper.language}>
      <Page size="A4" style={paperStyles.page}>
        <Watermark>{paper.watermark}</Watermark>
        <Text style={styles.university}>{paper.university}</Text>
        <Text style={styles.title}>{paper.title}</Text>
        <View style={styles.identity}>
          {paper.identity.map(({ label, value, note }) => (
            <View key={label} style={styles.field}>
              <Text style={styles.label}>{label}</Text>
              <Text style={styles.strong}>{value}</Text>
              {note ? <Text style={styles.note}>{note}</Text> : null}
            </View>
          ))}
        </View>
        <View style={[styles.line, styles.cells, styles.strong]}>
          {paper.columns.map((column) => (
            <Text key={column.key} style={styleOf(column)}>
              {column.label}
            </Text>
          ))}
        </View>
        {paper.rows.map((row) => (
          <View key={row.id} style={styles.line} wrap={false}>
            <View style={styles.cells}>
              {paper.columns.map((column) => (
                <Text key={column.key} style={styleOf(column)}>
                  {row.cells[column.key]}
                </Text>
              ))}
            </View>
            {row.note ? <Text style={styles.rowNote}>{row.note}</Text> : null}
          </View>
        ))}
        {paper.totals.length > 0 ? (
          <View style={styles.totals} wrap={false}>
            {paper.totals.map(({ label, value }) => (
              <View key={label} style={styles.total}>
                <Text>{label}</Text>
                <Text style={styles.strong}>{value}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <PaperFooter>{paper.footer}</PaperFooter>
      </Page>
    </Document>,
  );
}
