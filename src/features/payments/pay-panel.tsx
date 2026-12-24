"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { BANKS, groupDigits, isUsable, timeLeft, type Bank } from "@/lib/academic/bills";
import { useNow } from "@/lib/use-now";

import { createNumber, simulatePayment } from "./actions";
import type { PaymentError, PaymentResult } from "./errors";
import type { BillDetail } from "./queries";

type Props = { billId: string; total: string; account: BillDetail["account"]; now: string };

/** Choose a pretend bank, get a dummy number for 24 hours, and pretend to pay. No money moves. */
export function PayPanel({ billId, total, account, now: initialNow }: Props) {
  const t = useTranslations("bills.pay");
  const banks = useTranslations("bills.banks");
  const errors = useTranslations("errors.payments");
  const now = useNow(initialNow, 1000);
  const [bank, setBank] = useState<Bank | null>(account?.bank ?? null);
  const [isChanging, setIsChanging] = useState(false);
  const [error, setError] = useState<PaymentError>();
  const [isPending, startTransition] = useTransition();
  const isReady = account !== null && isUsable(account, now);

  const run = (action: () => Promise<PaymentResult>) =>
    startTransition(async () => {
      const result = await action();
      setError(result.ok ? undefined : result.code);
      if (result.ok) setIsChanging(false);
    });

  const choice = (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => createNumber({ billId, bank }));
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("chooseBank")}</legend>
        <div className="grid gap-3 md:grid-cols-2">
          {BANKS.map((value) => (
            <label
              key={value}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-md border bg-surface px-4 has-checked:border-primary has-checked:font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            >
              <input
                type="radio"
                name="bank"
                value={value}
                checked={bank === value}
                onChange={() => setBank(value)}
                className="size-5 accent-primary outline-none"
              />
              {banks(value)}
            </label>
          ))}
        </div>
      </fieldset>
      <Button type="submit" disabled={isPending} className="self-start max-md:w-full">
        {t("create")}
      </Button>
    </form>
  );

  return (
    <section className="flex max-w-220 flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      {isReady ? (
        <>
          <dl className="flex flex-col gap-4">
            <div>
              <dt className="text-sm text-muted-foreground">{t("numberAt", { bank: banks(account.bank) })}</dt>
              <dd className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="text-lg font-bold whitespace-nowrap tabular-nums">{groupDigits(account.number)}</span>
                <span className="font-medium text-absent">{t("notReal")}</span>
              </dd>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">{t("amount")}</dt>
                <dd className="font-bold tabular-nums">{total}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">{t("validFor")}</dt>
                <dd role="timer" className="font-bold tabular-nums">
                  {timeLeft(account.expiresAt, now)}
                </dd>
              </div>
            </div>
          </dl>
          <p className="max-w-[70ch] text-muted-foreground">{t("explain")}</p>
          <div className="flex flex-col gap-3 md:flex-row">
            <Button disabled={isPending} onClick={() => run(() => simulatePayment(account.id))}>
              {t(isPending ? "paying" : "simulate")}
            </Button>
            <Button variant="outline" aria-expanded={isChanging} onClick={() => setIsChanging(!isChanging)}>
              {t("change")}
            </Button>
          </div>
          {isChanging ? <div className="border-t pt-4">{choice}</div> : null}
        </>
      ) : (
        <>
          <p className="max-w-[70ch] text-muted-foreground">{t(account ? "expired" : "intro")}</p>
          {choice}
        </>
      )}
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error ? errors(error) : null}
      </p>
    </section>
  );
}
