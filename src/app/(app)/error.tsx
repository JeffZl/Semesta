"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export default function ErrorPage() {
  const t = useTranslations("errors.page");
  return (
    <main className="mx-auto flex max-w-300 flex-col items-start gap-4 px-4 py-8 md:px-8">
      <h1 className="text-xl font-bold">{t("title")}</h1>
      <p className="max-w-[60ch] text-muted-foreground">{t("body")}</p>
      <Button onClick={() => window.location.reload()}>{t("retry")}</Button>
    </main>
  );
}
