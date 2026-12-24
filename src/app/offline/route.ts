import { getTranslations } from "next-intl/server";

import { HTML_LANG, LOCALES } from "@/i18n/locales";

/** The same for everyone, so the service worker may keep it. */
export const dynamic = "force-static";

/**
 * Shown without a connection. It carries its own style, because nothing else can be loaded then, and it
 * speaks all three languages, because it is saved before anyone chooses one.
 */
export async function GET() {
  const parts = await Promise.all(
    LOCALES.map(async (locale) => {
      const t = await getTranslations({ locale, namespace: "device" });
      return `<section lang="${HTML_LANG[locale]}"><h2>${t("offline.title")}</h2><p>${t("offline.body")}</p></section>`;
    }),
  );
  const retry = await Promise.all(
    LOCALES.map(async (locale) => {
      const t = await getTranslations({ locale, namespace: "device" });
      return `<span lang="${HTML_LANG[locale]}">${t("offline.retry")}</span>`;
    }),
  );
  return new Response(
    `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Semesta</title>
<style>
:root { color-scheme: light dark; --back: #fafaf9; --text: #1c1917; --muted: #57534e; --main: #14532d; --on: #fff; }
@media (prefers-color-scheme: dark) {
  :root { --back: #0c0f0d; --text: #f5f5f4; --muted: #a8a29e; --main: #4ade80; --on: #0c0f0d; }
}
body { margin: 0; background: var(--back); color: var(--text); font: 16px/1.5 system-ui, sans-serif; }
main { box-sizing: border-box; min-height: 100vh; min-height: 100dvh; max-width: 36rem; margin: auto; padding: 24px 16px;
  display: flex; flex-direction: column; justify-content: center; gap: 24px; }
h1 { margin: 0; font-size: 28px; line-height: 36px; }
h2 { margin: 0; font-size: 16px; }
p { margin: 0; color: var(--muted); }
button { align-self: flex-start; min-height: 44px; padding: 8px 16px; border: 0; border-radius: 8px;
  background: var(--main); color: var(--on); font: 500 14px/1.4 system-ui, sans-serif; cursor: pointer; }
button span + span::before { content: "/"; margin: 0 6px; }
button:focus-visible { outline: 2px solid var(--main); outline-offset: 2px; }
</style>
</head>
<body>
<main>
<h1>Semesta</h1>
${parts.join("\n")}
<button type="button" onclick="location.reload()">${retry.join("")}</button>
</main>
</body>
</html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate" } },
  );
}
