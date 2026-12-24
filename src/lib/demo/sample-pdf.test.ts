import { describe, expect, it } from "vitest";

import { samplePdf } from "./sample-pdf";

describe("samplePdf", () => {
  const text = new TextDecoder().decode(samplePdf("Contoh (satu)"));

  it("escapes brackets and says that it is a demo", () => {
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text).toContain("(Contoh \\(satu\\)) Tj");
    expect(text).toContain("DEMO");
  });

  it("points to every object at the right place", () => {
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe("xref");
    const offsets = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((match) => Number(match[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((offset, index) => expect(text.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true));
  });
});
