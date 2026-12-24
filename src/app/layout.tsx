import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { ThemeProvider } from "next-themes";

import { ServiceWorker } from "@/features/pwa/service-worker";
import { HTML_LANG } from "@/i18n/locales";

import { ChineseFont } from "./fonts/chinese-font";
import { jakarta } from "./fonts/jakarta";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return {
    title: { default: t("name"), template: `%s | ${t("name")}` },
    description: t("tagline"),
    appleWebApp: { title: t("name"), statusBarStyle: "default" },
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-180.png" },
  };
}

export const viewport: Viewport = {
  // The bottom bar keeps clear of the edge of the phone by itself.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafaf9" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0f0d" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();

  return (
    <html
      lang={HTML_LANG[locale]}
      className={jakarta.variable}
      suppressHydrationWarning
    >
      <body>
        {locale === "zh" ? <ChineseFont /> : null}
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <NextIntlClientProvider>{children}</NextIntlClientProvider>
        </ThemeProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
