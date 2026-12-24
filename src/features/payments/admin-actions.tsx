"use client";

import { useTranslations } from "next-intl";

import { CountAction } from "@/components/count-action";

import { issueRegistrationBills, remindUnpaid } from "./actions";

/** Issues what is missing, and reminds everyone who still has to pay soon. */
export function BillActions({ semesterId }: { semesterId: string }) {
  const t = useTranslations("bills.admin");
  const errors = useTranslations("errors.payments");
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <CountAction
        label={t("issue")}
        hint={t("issueHint")}
        action={() => issueRegistrationBills(semesterId)}
        resultText={(count) => t("issued", { count })}
        errorText={errors}
      />
      <CountAction
        label={t("remind")}
        hint={t("remindHint")}
        variant="outline"
        action={remindUnpaid}
        resultText={(count) => t("reminded", { count })}
        errorText={errors}
      />
    </div>
  );
}
