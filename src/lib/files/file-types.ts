/** The files people may upload. The storage buckets have the same list and size limit. */
export const FILE_TYPES = {
  pdf: { mime: "application/pdf", signature: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    signature: [0x50, 0x4b, 0x03, 0x04],
  },
  pptx: {
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    signature: [0x50, 0x4b, 0x03, 0x04],
  },
  xlsx: {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    signature: [0x50, 0x4b, 0x03, 0x04],
  },
  zip: { mime: "application/zip", signature: [0x50, 0x4b, 0x03, 0x04] },
  png: { mime: "image/png", signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  jpg: { mime: "image/jpeg", signature: [0xff, 0xd8, 0xff] },
} as const;

export type FileExtension = keyof typeof FILE_TYPES;
export const FILE_EXTENSIONS = Object.keys(FILE_TYPES) as [FileExtension, ...FileExtension[]];
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** Posters load on every list of events. Their bucket has the same limit. */
export const MAX_POSTER_BYTES = 5 * 1024 * 1024;
/** Enough of the start of a file to recognize it. */
export const SIGNATURE_BYTES = 8;
/** For the accept attribute of a file field. */
export const ACCEPTED_FILES = [...FILE_EXTENSIONS.map((extension) => `.${extension}`), ".jpeg"].join(",");

export function extensionOf(fileName: string): FileExtension | null {
  const ending = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase();
  const extension = ending === "jpeg" ? "jpg" : ending;
  return FILE_EXTENSIONS.find((known) => known === extension) ?? null;
}

/** Whether the content starts like a file of this type, whatever its name says. */
export function hasSignature(start: Uint8Array, extension: FileExtension): boolean {
  return FILE_TYPES[extension].signature.every((byte, index) => start[index] === byte);
}

/** Browsers can show these. Everything else is downloaded. */
export const opensInBrowser = (extension: FileExtension | null): boolean =>
  extension === "pdf" || extension === "png" || extension === "jpg";

/** A safe name for a download, such as "Tugas 1 Ringkasan.docx". */
export function downloadName(title: string, extension: string): string {
  const name = title
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} ._-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${name || "file"}.${extension}`;
}
