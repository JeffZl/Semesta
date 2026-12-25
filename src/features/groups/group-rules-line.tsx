import { useTranslations } from "next-intl";

import { useDayTime } from "@/features/learning/moment";
import type { GroupRules } from "@/lib/academic/groups";

/** How large the groups are, and until when students choose. */
export function GroupRulesLine({ rules, canChoose }: { rules: GroupRules; canChoose: boolean }) {
  const t = useTranslations("groups");
  const dayTime = useDayTime();
  return (
    <p className="text-sm text-muted-foreground tabular-nums">
      {rules.min === rules.max ? t("sizeExact", { min: rules.min }) : t("size", { min: rules.min, max: rules.max })}
      {canChoose && rules.closesAt ? <> {t("chooseUntil", { time: dayTime(rules.closesAt) })}</> : null}
    </p>
  );
}
