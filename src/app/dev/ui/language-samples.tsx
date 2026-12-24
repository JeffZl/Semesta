"use client";

import { NextIntlClientProvider } from "next-intl";

import { SessionStrip } from "@/components/session-strip";
import { StatusBadge } from "@/components/status-badge";
import { HTML_LANG, LOCALE_NAMES, LOCALES, TIME_ZONE } from "@/i18n/locales";
import { cn } from "@/lib/utils";

import en from "../../../../messages/en.json";
import id from "../../../../messages/id.json";
import zh from "../../../../messages/zh.json";
import { SAMPLES } from "./samples";

const MESSAGES = { id, en, zh };
const MODES = ["light", "dark"] as const;

/** Every language in both modes at once, whatever the page itself is set to. */
export function LanguageSamples() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {MODES.map((mode) => (
        <div key={mode} className={cn(mode, "flex flex-col gap-8 rounded-md border bg-surface p-4 text-foreground")}>
          {LOCALES.map((locale) => (
            <NextIntlClientProvider key={locale} locale={locale} messages={MESSAGES[locale]} timeZone={TIME_ZONE}>
              <div lang={HTML_LANG[locale]} className="flex flex-col gap-3 font-sans">
                <h3 className="text-sm text-muted-foreground">{LOCALE_NAMES[locale]}</h3>
                <SessionStrip cells={SAMPLES.midSemester} size="large" />
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status="session.live" />
                  <StatusBadge status="krs.submitted" />
                  <StatusBadge status="bill.overdue" />
                </div>
              </div>
            </NextIntlClientProvider>
          ))}
        </div>
      ))}
    </div>
  );
}
