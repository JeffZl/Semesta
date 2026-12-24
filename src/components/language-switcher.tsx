"use client";

import { useLocale, useTranslations } from "next-intl";
import { useOptimistic, useTransition } from "react";

import { SegmentedControl } from "@/components/segmented-control";
import { setLocale } from "@/features/preferences/actions";
import { HTML_LANG, LOCALE_NAMES, LOCALES } from "@/i18n/locales";

const OPTIONS = LOCALES.map((locale) => ({
  value: locale,
  label: LOCALE_NAMES[locale],
  lang: HTML_LANG[locale],
}));

export function LanguageSwitcher() {
  const t = useTranslations("language");
  const [selected, setSelected] = useOptimistic(useLocale());
  const [, startTransition] = useTransition();

  return (
    <SegmentedControl
      label={t("label")}
      options={OPTIONS}
      value={selected}
      onChange={(locale) =>
        startTransition(async () => {
          setSelected(locale);
          await setLocale(locale);
        })
      }
    />
  );
}
