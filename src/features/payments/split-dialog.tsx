"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";

import { splitInParts } from "./actions";
import type { PaymentError } from "./errors";

type Option = { value: number; label: string; lines: readonly string[] };
type Props = { billId: string; current: number; options: readonly Option[] };

/** Every choice shows its amounts and last days, so nobody has to calculate. */
export function SplitDialog({ billId, current, options }: Props) {
  const t = useTranslations("bills.parts");
  const errors = useTranslations("errors.payments");
  return (
    <div>
      <ActionDialog<PaymentError>
        label={t(current === 1 ? "split" : "change")}
        submit={t("save")}
        title={t("how")}
        body={t("changeHint")}
        variant="outline"
        errorText={errors}
        save={(form) => splitInParts({ billId, parts: String(form.get("parts") ?? "") })}
      >
        {() => (
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">{t("how")}</legend>
            {options.map(({ value, label, lines }) => (
              <label
                key={value}
                className="flex min-h-14 cursor-pointer items-start gap-3 rounded-md border bg-surface p-4 has-checked:border-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
              >
                <input
                  type="radio"
                  name="parts"
                  value={value}
                  defaultChecked={value === current}
                  className="mt-0.5 size-5 shrink-0 accent-primary outline-none"
                />
                <span className="min-w-0">
                  <span className="font-medium">{label}</span>
                  {lines.map((line) => (
                    <span key={line} className="block text-sm text-muted-foreground tabular-nums">
                      {line}
                    </span>
                  ))}
                </span>
              </label>
            ))}
          </fieldset>
        )}
      </ActionDialog>
    </div>
  );
}
