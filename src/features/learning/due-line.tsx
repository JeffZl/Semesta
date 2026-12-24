import { useTranslations } from "next-intl";

import { useDayTime } from "./moment";

export function DueLine({ dueAt }: { dueAt: string }) {
  const t = useTranslations("learning.assignments");
  const dayTime = useDayTime();
  return <p className="text-sm text-muted-foreground tabular-nums">{t("due", { time: dayTime(dueAt) })}</p>;
}
