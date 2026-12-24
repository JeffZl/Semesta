import { describe, expect, it } from "vitest";

import { downloadName, extensionOf, hasSignature, opensInBrowser } from "./file-types";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("extensionOf", () => {
  it.each([
    ["Tugas.PDF", "pdf"],
    ["foto.jpeg", "jpg"],
    ["arsip.tar.zip", "zip"],
    ["tugas.pdf.exe", null],
    ["tanpa akhiran", null],
    ["halaman.html", null],
    ["gambar.svg", null],
  ])("%s is %s", (name, extension) => {
    expect(extensionOf(name)).toBe(extension);
  });
});

describe("hasSignature", () => {
  it("looks at the content, not the name", () => {
    expect(hasSignature(bytes("%PDF-1.7"), "pdf")).toBe(true);
    expect(hasSignature(bytes("<script>"), "pdf")).toBe(false);
    expect(hasSignature(new Uint8Array([0x50, 0x4b, 3, 4]), "docx")).toBe(true);
    expect(hasSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "png")).toBe(false);
    expect(hasSignature(new Uint8Array(), "jpg")).toBe(false);
  });
});

describe("downloads", () => {
  it("get a safe name", () => {
    expect(downloadName('Tugas 1: "Ringkasan"\r\n../', "pdf")).toBe("Tugas 1 Ringkasan ...pdf");
    expect(downloadName("期中作业", "docx")).toBe("期中作业.docx");
    expect(downloadName("///", "zip")).toBe("file.zip");
  });

  it("open in the browser only when that is safe", () => {
    expect(opensInBrowser("pdf")).toBe(true);
    expect(opensInBrowser("docx")).toBe(false);
    expect(opensInBrowser(null)).toBe(false);
  });
});
