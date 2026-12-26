import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { FULL_DATE, RUPIAH } from "@/i18n/formats";
import { billStatus, krsBlock, lastDayToPay, needsAttention, sortBills } from "@/lib/academic/bills";
import type { Term } from "@/lib/academic/semester";

import { getBills, type Bill } from "./queries";
import { billText } from "./text";

/** "Terakhir 28 Juli 2026" or "Dibayar 3 Juli 2026". */
export async function BillDate({ bill }: { bill: Pick<Bill, "dueAt" | "paidAt"> }) {
  const t = await getTranslations("bills");
  const format = await getFormatter();
  return (
    <span className="tabular-nums">
      {bill.paidAt
        ? t("paidOn", { date: format.dateTime(new Date(bill.paidAt), FULL_DATE) })
        : t("dueOn", { date: format.dateTime(lastDayToPay(bill.dueAt), FULL_DATE) })}
    </span>
  );
}

/** Below an amount: which part of the bill it is. Nothing for a bill that is paid at once. */
export async function PartNote({ bill }: { bill: Pick<Bill, "parts" | "next" | "total"> }) {
  if (bill.parts.length === 0) return null;
  const t = await getTranslations("bills.parts");
  const text = await billText();
  return (
    <span className="block text-sm font-normal whitespace-normal text-muted-foreground tabular-nums">
      {bill.next
        ? t("next", { number: bill.next.number, count: bill.parts.length, total: text.money(bill.total) })
        : t("all", { count: bill.parts.length })}
    </span>
  );
}

type OpenBillsProps = { studentId: string; path: string; isAlways?: boolean };

/** On the home pages: what has to be paid soon, or every open bill for parents. Often nothing. */
export async function OpenBills({ studentId, path, isAlways = false }: OpenBillsProps) {
  const now = new Date();
  const open = sortBills(await getBills(studentId)).filter((bill) =>
    isAlways ? bill.paidAt === null : needsAttention(bill, now),
  );
  if (open.length === 0 && !isAlways) return null;
  const t = await getTranslations("bills");
  const text = await billText();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("open")}</h2>
      {open.length === 0 ? (
        <p className="text-muted-foreground">{t("nothingOpen")}</p>
      ) : (
        <ul className="divide-y rounded-md border bg-surface">
          {open.map((bill) => (
            <li key={bill.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <h3 className="font-medium">{t(`kinds.${bill.kind}`)}</h3>
                <p className="text-sm text-muted-foreground">
                  {text.semester(bill)}
                  <span className="block">
                    <BillDate bill={bill} />
                  </span>
                </p>
                <p className="flex flex-wrap items-center gap-3 pt-2">
                  <span className="font-bold tabular-nums">{text.money(bill.toPay)}</span>
                  <StatusBadge status={`bill.${bill.status}`} />
                </p>
                <PartNote bill={bill} />
              </div>
              <Button asChild className="self-start md:self-auto">
                <Link href={`${path}/${bill.id}`}>{t("payAction")}</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** On the KRS page: why it cannot be submitted yet, with the bill to pay. */
export async function getKrsFeeNotice(studentId: string, semester: { id: string; term: Term }) {
  const semesterId = semester.id;
  const now = new Date();
  const bills = await getBills(studentId);
  const block = krsBlock(bills, semester, now);
  if (!block) return null;
  const bill = sortBills(bills).find((item) =>
    block === "bill_overdue"
      ? item.semesterId !== semesterId && billStatus(item, now) === "overdue"
      : item.semesterId === semesterId && item.kind === "registration",
  );
  const t = await getTranslations("bills.krs");
  const words = await getTranslations("bills");
  const format = await getFormatter();
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p className="max-w-[70ch]">{bill ? t(block, { amount: format.number(bill.toPay, RUPIAH) }) : t("notIssued")}</p>
      {bill ? (
        <Button asChild className="self-start md:self-auto">
          <Link href={`/student/payments/${bill.id}`}>{words("payAction")}</Link>
        </Button>
      ) : null}
    </section>
  );
}
