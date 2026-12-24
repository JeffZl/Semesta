"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { SegmentedControl } from "@/components/segmented-control";

const THEMES = ["light", "dark", "system"] as const;
type Theme = (typeof THEMES)[number];

const subscribe = () => () => {};

export function ThemeSwitcher() {
  const t = useTranslations("theme");
  const { theme, setTheme } = useTheme();
  // The saved theme is only known in the browser, so nothing is selected in the server HTML.
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  return (
    <SegmentedControl
      label={t("label")}
      options={THEMES.map((value) => ({ value, label: t(value) }))}
      value={mounted ? (theme as Theme | undefined) : undefined}
      onChange={setTheme}
    />
  );
}
