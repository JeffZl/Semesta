/** A one-page PDF with two lines of plain Latin text, so the demo needs no real documents. */
export function samplePdf(title: string): Uint8Array {
  const escape = (text: string) => text.replace(/[\\()]/g, "\\$&");
  const content = [
    "BT /F1 24 Tf 72 740 Td",
    `(${escape(title)}) Tj`,
    "/F1 12 Tf 0 -32 Td",
    "(DEMO - berkas contoh dari Semesta, bukan dokumen asli.) Tj ET",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const table = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${body.lastIndexOf("xref\n0")}\n%%EOF\n`;
  return new TextEncoder().encode(body);
}
