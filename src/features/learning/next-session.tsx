import { useTranslations } from "next-intl";

import { useDayTime } from "./moment";
import type { ClassSummary } from "./queries";

export function NextSession({ sessions, now }: Pick<ClassSummary, "sessions"> & { now: Date }) {
  const t = useTranslations("learning");
  const dayTime = useDayTime();
  const next = sessions
    .filter(({ status, starts_at }) => status === "scheduled" && new Date(starts_at) > now)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  return <p className="text-sm tabular-nums">{next ? t("next", { time: dayTime(next.starts_at) }) : t("noNext")}</p>;
}
