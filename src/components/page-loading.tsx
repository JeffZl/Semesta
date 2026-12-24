import { useTranslations } from "next-intl";

export function PageLoading() {
  const t = useTranslations();
  return (
    <div role="status" className="mx-auto flex max-w-300 flex-col gap-6 px-4 py-8 md:px-8">
      <span className="sr-only">{t("loading")}</span>
      <div className="h-9 w-48 animate-pulse rounded-md bg-muted" />
      <div className="h-24 w-full max-w-160 animate-pulse rounded-md bg-muted" />
    </div>
  );
}
