import localFont from "next/font/local";

/** Kept in the repository, so a build never waits for Google Fonts. */
export const jakarta = localFont({
  src: "./plus-jakarta-sans-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--font-jakarta",
  display: "swap",
});
