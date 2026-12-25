import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

import { ownAddresses } from "./scripts/lib/addresses.mjs";

const PDF_FONT_FILES = [
  "./node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-{400,700}-normal.woff",
  "./node_modules/@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-{400,700}-normal.woff",
];
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  // Without this, pages open on the phone but no button works. The live site does not use it.
  allowedDevOrigins: process.env.NODE_ENV === "development" ? ownAddresses() : [],
  // Event posters come from their public bucket, and from nowhere else.
  images: {
    remotePatterns: supabaseUrl ? [new URL(`${supabaseUrl}/storage/v1/object/public/event-posters/**`)] : [],
  },
  // The PDF fonts are read from disk, so they must travel with the pages that make PDFs.
  outputFileTracingIncludes: {
    // Making new demo data puts the sample posters in storage.
    "/admin/demo": ["./src/lib/demo/posters/*.jpg"],
    "/api/cron/demo-reset": ["./src/lib/demo/posters/*.jpg"],
    "/api/calendar/**": PDF_FONT_FILES,
    "/api/certificates/**": PDF_FONT_FILES,
    "/api/receipts/**": PDF_FONT_FILES,
    "/api/records/**": PDF_FONT_FILES,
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
