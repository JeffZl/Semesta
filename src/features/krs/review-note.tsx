import { useFormatter, useTranslations } from "next-intl";

import { FULL_DATE } from "@/i18n/formats";

import type { SavedKrs } from "./types";

/** When the KRS was sent and reviewed, and what the advisor wrote. */
export function ReviewNote({ krs }: { krs: SavedKrs }) {
  const t = useTranslations("krs.state");
  const format = useFormatter();
  const date = (moment: string) => format.dateTime(new Date(moment), FULL_DATE);
  return (
    <>
      <p className="text-sm text-muted-foreground empty:hidden">
        {krs.submittedAt ? <span className="block">{t("submittedOn", { date: date(krs.submittedAt) })}</span> : null}
        {krs.reviewedAt ? <span className="block">{t("reviewedOn", { date: date(krs.reviewedAt) })}</span> : null}
      </p>
      {krs.note ? (
        <div className="max-w-160 rounded-md border bg-surface p-4">
          <p className="text-sm font-medium">{t("note")}</p>
          <p className="[overflow-wrap:anywhere] whitespace-pre-line">{krs.note}</p>
        </div>
      ) : null}
    </>
  );
}
