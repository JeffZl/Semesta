import { useTranslations } from "next-intl";

/** In place of every form while the owner has stopped all posting. */
export function StoppedNote() {
  const t = useTranslations("discussion");
  return <p className="max-w-[70ch] rounded-md border bg-surface p-4 text-muted-foreground">{t("stopped")}</p>;
}
