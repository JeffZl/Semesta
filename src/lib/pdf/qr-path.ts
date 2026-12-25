import { encodeQR } from "qr";

/** A QR code as one path, for a paper. The empty paper around it is its quiet zone, so it has no border. */
export function qrPath(text: string): { path: string; size: number } {
  // The library always adds a border.
  const modules = encodeQR(text, "raw", { border: 1, ecc: "medium" })
    .slice(1, -1)
    .map((row) => row.slice(1, -1));
  return {
    size: modules.length,
    path: modules.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? [`M${x} ${y}h1v1h-1z`] : []))).join(""),
  };
}
