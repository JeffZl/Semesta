import { Download } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { PaperSheet } from "@/components/paper-sheet";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { BackLink } from "@/features/learning/class-frame";
import { getRecord } from "@/features/records/queries";

import { BillDate } from "./bill-parts";
import { DiscountDialog } from "./discount-dialog";
import { PayPanel } from "./pay-panel";
import { getBill } from "./queries";
import { billText, receiptPaper } from "./text";

type Props = { billId: string; role: "student" | "parent" | "admin" };

/** One bill: its lines, then the way to pay it, or the receipt. */
export async function BillPage({ billId, role }: Props) {
  const bill = await getBill(billId);
  const record = bill && (await getRecord(bill.studentId));
  if (!bill || !record) notFound();
  const t = await getTranslations("bills");
  const grades = await getTranslations("grades");
  const text = await billText();
  const receipt = await receiptPaper(bill, record.student);
  const discount = bill.items.find(({ kind }) => kind === "discount");

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={`/${role}/payments`}>{t("back")}</BackLink>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold">{t(`kinds.${bill.kind}`)}</h1>
          <StatusBadge status={`bill.${bill.status}`} />
        </div>
        <p className="text-muted-foreground">
          {role === "student" ? null : <span className="block text-foreground">{record.student.name}</span>}
          {text.semester(bill)}
          <span className="block">
            <BillDate bill={bill} />
          </span>
        </p>
      </div>

      {receipt ? (
        <>
          <Button asChild variant="outline" className="self-start">
            <a href={`/api/receipts/${bill.id}`} download>
              <Download aria-hidden />
              {grades("download")}
            </a>
          </Button>
          <PaperSheet paper={receipt} />
        </>
      ) : (
        <>
          <section className="flex max-w-220 flex-col gap-3">
            <h2 className="text-lg font-bold">{t("lines")}</h2>
            <dl className="divide-y rounded-md border bg-surface px-4">
              {bill.items.map((item) => (
                <div key={item.kind} className="flex items-baseline justify-between gap-4 py-3">
                  <dt className="min-w-0 [overflow-wrap:anywhere]">{text.line(item)}</dt>
                  <dd className="shrink-0 tabular-nums">{text.money(item.amount)}</dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-4 py-3 font-bold">
                <dt>{t("total")}</dt>
                <dd className="tabular-nums">{text.money(bill.total)}</dd>
              </div>
            </dl>
            {role === "admin" && !bill.paidAt ? (
              <DiscountDialog
                billId={bill.id}
                discount={discount ? { description: discount.description ?? "", amount: -discount.amount } : null}
              />
            ) : null}
          </section>
          {bill.paidAt ? (
            <p className="text-muted-foreground">{t("nothingToPay")}</p>
          ) : role === "admin" ? null : (
            <PayPanel
              billId={bill.id}
              total={text.money(bill.total)}
              account={bill.account}
              now={new Date().toISOString()}
            />
          )}
        </>
      )}
    </div>
  );
}
