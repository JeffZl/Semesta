/**
 * Noto Sans SC is about 100 files, so its stylesheet is linked only on pages that show Chinese.
 * The browser then downloads just the files whose characters are used.
 */
export function ChineseFont() {
  // eslint-disable-next-line @next/next/no-css-tags -- importing it would add its rules to every language
  return <link rel="stylesheet" href="/fonts/noto-sans-sc/index.css" precedence="default" />;
}
