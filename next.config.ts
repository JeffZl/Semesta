import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // The PDF fonts are read from disk, so they must travel with the pages that make PDFs.
  outputFileTracingIncludes: {
    "/api/calendar/**": [
      "./node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-{400,700}-normal.woff",
      "./node_modules/@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-{400,700}-normal.woff",
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
