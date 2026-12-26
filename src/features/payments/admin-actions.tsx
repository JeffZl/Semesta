"use client";

import { useTranslations } from "next-intl";

import { CountAction } from "@/components/count-action";

import { issueRegistrationBills, remindUnpaid } from "./actions";

/** A semester antara has no registration fee. Issues what is missing, and reminds everyone who still has to pay soon. */
export function BillActions({ semesterId, hasRegistration }: { semesterId: string; hasRegistration: boolean }) {
  const t = useTranslations("bills.admin");
  const errors = useTranslations("errors.payments");
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {hasRegistration ? (
        <CountAction
          label={t("issue")}
          hint={t("issueHint")}
          action={() => issueRegistrationBills(semesterId)}
          resultText={(count) => t("issued", { count })}
          errorText={errors}
        />
      ) : (
        <p className="max-w-[70ch]">{t("noRegistration")}</p>
      )}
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
