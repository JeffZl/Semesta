import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { sortBills } from "@/lib/academic/bills";

import { BillDate, PartNote } from "./bill-parts";
import { getBills, type Bill } from "./queries";
import { billText } from "./text";

type Props = {
  studentId: string;
  /** The address of this page. Every bill has its own page below it. */
  path: string;
  /** For parents: which child this is. */
  picker?: React.ReactNode;
  /** For students: the way to the scholarships. */
  tabs?: React.ReactNode;
};

/** Pembayaran: what has to be paid first, and then everything that is paid. */
export async function BillsPage({ studentId, path, picker, tabs }: Props) {
  const t = await getTranslations("bills");
  const nav = await getTranslations("nav.items");
  const bills = sortBills(await getBills(studentId));
  const open = bills.filter(({ paidAt }) => paidAt === null);
  const paid = bills.filter(({ paidAt }) => paidAt !== null);

  return (
    <div className="flex flex-col gap-6">
      {picker}
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">{nav("payments.label")}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t("simulated")}</p>
      </div>
      {tabs}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("open")}</h2>
        {open.length > 0 ? (
          <BillTable label={t("open")} bills={open} path={path} />
        ) : (
          <p className="text-muted-foreground">{t("nothingOpen")}</p>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("paid")}</h2>
        {paid.length > 0 ? (
          <BillTable label={t("paid")} bills={paid} path={path} />
        ) : (
          <p className="text-muted-foreground">{t("nothingPaid")}</p>
        )}
      </section>
    </div>
  );
}

async function BillTable({ label, bills, path }: { label: string; bills: readonly Bill[]; path: string }) {
  const t = await getTranslations("bills");
  const text = await billText();
  return (
    <DataTable
      label={label}
      rows={bills}
      rowKey={({ id }) => id}
      columns={[
        {
          key: "bill",
          label: t("columns.bill"),
          isTitle: true,
          cell: (bill) => (
            <>
              {t(`kinds.${bill.kind}`)}
              <span className="block text-sm font-normal text-muted-foreground">{text.semester(bill)}</span>
            </>
          ),
        },
        { key: "date", label: t("columns.date"), cell: (bill) => <BillDate bill={bill} /> },
        { key: "status", label: t("columns.status"), cell: (bill) => <StatusBadge status={`bill.${bill.status}`} /> },
        {
          key: "amount",
          label: t("columns.amount"),
          isNumber: true,
          cell: (bill) => (
            <>
              {text.money(bill.toPay)}
              <PartNote bill={bill} />
            </>
          ),
        },
        {
          key: "action",
          label: t("columns.action"),
          isAction: true,
          cell: (bill) => {
            const name = `${t(`kinds.${bill.kind}`)}, ${text.semester(bill)}`;
            return (
              <Button asChild variant={bill.paidAt ? "outline" : "default"}>
                <Link href={`${path}/${bill.id}`} aria-label={t(bill.paidAt ? "receiptOf" : "payOne", { bill: name })}>
                  {t(bill.paidAt ? "receiptAction" : "payAction")}
                </Link>
              </Button>
            );
          },
        },
      ]}
    />
  );
}
