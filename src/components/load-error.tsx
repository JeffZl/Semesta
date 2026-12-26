"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

/** What people see when a page could not be loaded. */
export function LoadError() {
  const t = useTranslations("errors.page");
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-xl font-bold">{t("title")}</h1>
      <p className="max-w-[60ch] text-muted-foreground">{t("body")}</p>
      <Button onClick={() => window.location.reload()}>{t("retry")}</Button>
    </div>
  );
}
