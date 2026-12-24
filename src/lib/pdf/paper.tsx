import "server-only";

import { StyleSheet, Text, View } from "@react-pdf/renderer";

import { PDF_FONTS } from "./fonts";

/** Paper is always light, so these are the light theme's colors. */
export const PDF_COLORS = { ink: "#1c1917", muted: "#57534e", line: "#e7e5e4", watermark: "#f0efee" } as const;

export const paperStyles = StyleSheet.create({
  page: { padding: 40, paddingBottom: 56, fontFamily: PDF_FONTS, fontSize: 10, color: PDF_COLORS.ink },
  watermark: {
    position: "absolute",
    top: 330,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 130,
    fontWeight: 700,
    color: PDF_COLORS.watermark,
    transform: "rotate(-30deg)",
  },
  footer: {
    position: "absolute",
    bottom: 28,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: PDF_COLORS.muted,
  },
});

/** Behind everything on every page, so nobody takes a demo paper for a real one. */
export const Watermark = ({ children }: { children: string }) => (
  <Text style={paperStyles.watermark} fixed>
    {children}
  </Text>
);

export const PaperFooter = ({ children }: { children: string }) => (
  <View style={paperStyles.footer} fixed>
    <Text>{children}</Text>
    <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
  </View>
);

export const pdfResponse = (pdf: Buffer, name: string) =>
  new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "private, no-store",
    },
  });
