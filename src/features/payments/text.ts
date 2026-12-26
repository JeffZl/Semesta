import "server-only";

import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import type { TablePaper } from "@/components/paper-sheet";
import type { getRecord } from "@/features/records/queries";
import { FULL_DATE, RUPIAH, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { groupDigits, type BillItem } from "@/lib/academic/bills";

import type { Bill, BillDetail, Payment } from "./queries";

type Student = NonNullable<Awaited<ReturnType<typeof getRecord>>>["student"];

/** The words of a bill, in the reader's language. */
export async function billText() {
  const t = await getTranslations("bills");
  const names = await getTranslations("semester");
  const format = await getFormatter();
  return {
    semester: ({ term, year }: Pick<Bill, "term" | "year">) => names("name", { term: names(`terms.${term}`), year }),
    line: (item: BillItem) =>
      item.kind === "discount"
        ? item.source === "relief"
          ? t("items.relief")
          : (item.description ?? "")
        : item.kind === "sks"
          ? t("items.sks", { count: item.quantity, fee: format.number(item.amount / item.quantity, RUPIAH) })
          : t("items.registration"),
    money: (amount: number) => format.number(amount, RUPIAH),
  };
}

/** The receipt of one payment, for the page and the PDF. A part has its own. */
export async function receiptPaper(bill: BillDetail, payment: Payment, student: Student): Promise<TablePaper> {
  const t = await getTranslations("bills");
  const grades = await getTranslations("grades");
  const locale = await getLocale();
  const format = await getFormatter();
  const text = await billText();
  return {
    language: locale,
    university: grades("paper.university"),
    title: t("receipt.title"),
    watermark: grades("paper.watermark"),
    note: t("receipt.note"),
    footer: grades("paper.footer", { date: format.dateTime(new Date(), FULL_DATE) }),
    identity: [
      { label: t("receipt.number"), value: payment.receiptNumber },
      { label: t("receipt.paidAt"), value: format.dateTime(new Date(payment.paidAt), { ...FULL_DATE, ...TIME }) },
      { label: grades("paper.name"), value: student.name },
      { label: grades("paper.nim"), value: student.nim },
      { label: grades("paper.program"), value: localized(student.program, locale) },
      { label: grades("paper.semester"), value: text.semester(bill) },
      { label: t("receipt.bank"), value: t(`banks.${payment.account.bank}`) },
      { label: t("pay.number"), value: groupDigits(payment.account.number), note: t("pay.notReal") },
    ],
    columns: [
      { key: "item", label: t("columns.item"), isWide: true },
      { key: "amount", label: t("columns.amount"), isNumber: true },
    ],
    rows:
      payment.part === null
        ? bill.items.map((item) => ({
            id: item.kind,
            cells: { item: text.line(item), amount: text.money(item.amount) },
          }))
        : [
            {
              id: String(payment.part),
              cells: {
                item: t("parts.line", {
                  bill: t(`kinds.${bill.kind}`),
                  number: payment.part,
                  count: bill.parts.length,
                  total: text.money(bill.total),
                }),
                amount: text.money(payment.amount),
              },
            },
          ],
    totals: [{ label: t("receipt.total"), value: text.money(payment.amount) }],
  };
}
