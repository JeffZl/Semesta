import "server-only";

import { join } from "node:path";

import { Font } from "@react-pdf/renderer";

import { breakWord } from "./line-breaks";

// next.config.ts lists the four files that are needed. Without the comment below, the build packs hundreds.
const PACKAGES = join(/* turbopackIgnore: true */ process.cwd(), "node_modules", "@fontsource");
const WEIGHTS = [400, 700] as const;

/** Every character missing from the first font comes from the second. Only used characters are embedded. */
export const PDF_FONTS = ["Plus Jakarta Sans", "Noto Sans SC"];

let isReady = false;

export function registerPdfFonts() {
  if (isReady) return;
  const register = (family: string, folder: string, subset: string) =>
    Font.register({
      family,
      fonts: WEIGHTS.map((fontWeight) => ({
        fontWeight,
        src: join(PACKAGES, folder, "files", `${folder}-${subset}-${fontWeight}-normal.woff`),
      })),
    });
  register("Plus Jakarta Sans", "plus-jakarta-sans", "latin");
  register("Noto Sans SC", "noto-sans-sc", "chinese-simplified");
  Font.registerHyphenationCallback(breakWord);
  isReady = true;
}
