import "server-only";

import { Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";

import { showCertificateCode } from "@/lib/academic/events";

import { paperStyles, PDF_COLORS } from "./paper";
import { qrPath } from "./qr-path";

export const letterStyles = StyleSheet.create({
  page: { ...paperStyles.page, padding: 56, fontSize: 11 },
  /** Everything except the footer, which disappears on a page with a line height. */
  body: { lineHeight: 1.35 },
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

export const LetterFacts = ({ facts }: { facts: readonly (readonly [label: string, value: string])[] }) => (
  <View style={letterStyles.facts}>
    {facts.map(([label, value]) => (
      <View key={label} style={letterStyles.fact}>
        <Text style={letterStyles.label}>{label}</Text>
        <Text style={letterStyles.value}>{value}</Text>
      </View>
    ))}
  </View>
);

/** The QR code opens the public page that says whether the paper is real. The code works by hand too. */
export function LetterCheck(props: { origin: string; code: string; label: string; hint: string }) {
  const { origin, code, label, hint } = props;
  const qr = qrPath(`${origin}/verify/${code}`);
  return (
    <View style={letterStyles.check} wrap={false}>
      <Svg width={72} height={72} viewBox={`0 0 ${qr.size} ${qr.size}`}>
        <Path d={qr.path} fill="#000000" />
      </Svg>
      <View>
        <Text style={letterStyles.small}>{label}</Text>
        <Text style={letterStyles.code}>{showCertificateCode(code)}</Text>
        <Text style={letterStyles.small}>{hint}</Text>
      </View>
    </View>
  );
}
