import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";

export function BestMark() {
  const t = useTranslations("discussion");
  return (
    <span className="inline-flex items-center gap-1 self-start text-sm font-medium text-present">
      <CircleCheck aria-hidden className="size-4 shrink-0" />
      {t("best")}
    </span>
  );
}
