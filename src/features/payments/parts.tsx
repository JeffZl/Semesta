import { Download } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { FULL_DATE } from "@/i18n/formats";
import { billStatus, canSplit, lastDayToPay, splitBill } from "@/lib/academic/bills";

import { BillDate } from "./bill-parts";
import type { BillDetail } from "./queries";
import { SplitDialog } from "./split-dialog";
import { billText } from "./text";

/** Cicilan: every part with its last day, its status, and its receipt. */
export async function BillParts({ bill }: { bill: BillDetail }) {
  const t = await getTranslations("bills.parts");
  const text = await billText();
  const now = new Date();
  return (
    <section className="flex max-w-220 flex-col gap-3">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <ol className="divide-y rounded-md border bg-surface">
        {bill.parts.map((part) => (
          <li key={part.number} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <h3 className="font-medium">{t("one", { number: part.number, count: bill.parts.length })}</h3>
              <p className="text-sm text-muted-foreground">
                <BillDate bill={part} />
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold tabular-nums">{text.money(part.amount)}</span>
              <StatusBadge status={`bill.${billStatus(part, now)}`} />
              {bill.payments.some((payment) => payment.part === part.number) ? (
                <Button asChild variant="outline">
                  <a
                    href={`/api/receipts/${bill.id}?part=${part.number}`}
                    download
                    aria-label={t("receiptOne", { number: part.number })}
                  >
                    <Download aria-hidden />
                    {t("receipt")}
                  </a>
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Pay at once, or in 2 or 3 parts. Shown only while that can still change. */
export async function SplitChoice({ bill }: { bill: BillDetail }) {
  if (!canSplit(bill, new Date())) return null;
  const t = await getTranslations("bills.parts");
  const format = await getFormatter();
  const text = await billText();
  const day = (dueAt: string) => format.dateTime(lastDayToPay(dueAt), FULL_DATE);
  const options = ([2, 3] as const).flatMap((count) => {
    const parts = splitBill(bill.total, count, bill.dueAt);
    return parts
      ? [
          {
            value: count,
            label: t("choice", { count }),
            lines: parts.map(({ amount, dueAt }) => t("choiceLine", { amount: text.money(amount), date: day(dueAt) })),
          },
        ]
      : [];
  });
  if (options.length === 0) return null;
  return (
    <section className="flex max-w-220 flex-col gap-3">
      <h2 className="text-lg font-bold">{t("how")}</h2>
      <p className="max-w-[70ch] text-muted-foreground">
        {t(bill.kind === "registration" ? "introRegistration" : "intro")}
      </p>
      <SplitDialog
        billId={bill.id}
        current={bill.parts.length || 1}
        options={[
          {
            value: 1,
            label: t("once"),
            lines: [t("choiceLine", { amount: text.money(bill.total), date: day(bill.dueAt) })],
          },
          ...options,
        ]}
      />
    </section>
  );
}
