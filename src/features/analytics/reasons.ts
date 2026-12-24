import "server-only";

import { getFormatter, getTranslations } from "next-intl/server";

import type { AttentionReason } from "@/lib/academic/analytics";

/** Turns a reason into words. The page and the CSV file say the same. */
export async function getReasonText() {
  const t = await getTranslations("analytics.reasons");
  const format = await getFormatter();
  return (reason: AttentionReason): string => {
    if (reason.code === "absences") return t("absences", { count: reason.count, limit: reason.limit });
    if (reason.code === "missing") return t("missing", { count: reason.count });
    return t("low_score", { average: format.number(reason.average) });
  };
}
