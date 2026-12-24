"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

import { setDiscount } from "./actions";
import type { PaymentError } from "./errors";

type Props = { billId: string; discount: { description: string; amount: number } | null };

/** A scholarship or another discount, as its own line on the bill. */
export function DiscountDialog({ billId, discount }: Props) {
  const t = useTranslations("bills.discount");
  const errors = useTranslations("errors.payments");
  const title = t(discount ? "change" : "add");
  return (
    <div>
      <ActionDialog<PaymentError>
        label={title}
        submit={t("save")}
        title={title}
        variant="outline"
        errorText={errors}
        fieldCodes={["description_required", "invalid_amount"]}
        save={(form) =>
          setDiscount({
            billId,
            description: String(form.get("description") ?? ""),
            amount: String(form.get("amount") ?? ""),
          })
        }
      >
        {(error) => (
          <>
            <FormField label={t("description")} hint={t("descriptionHint")} error={error("description_required")}>
              {(field) => (
                <Input {...field} name="description" maxLength={200} defaultValue={discount?.description ?? ""} />
              )}
            </FormField>
            <FormField label={t("amount")} hint={t("amountHint")} error={error("invalid_amount")}>
              {(field) => (
                <Input
                  {...field}
                  name="amount"
                  inputMode="numeric"
                  autoComplete="off"
                  defaultValue={discount ? String(discount.amount) : ""}
                />
              )}
            </FormField>
          </>
        )}
      </ActionDialog>
    </div>
  );
}
