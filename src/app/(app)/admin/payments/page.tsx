import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { LinkSelect } from "@/components/link-select";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { matches, pageOf, Pager, queryOf, SearchForm } from "@/features/admin/list-parts";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { AdminPaymentTabs } from "@/features/aid/tabs";
import { BillActions } from "@/features/payments/admin-actions";
import { BillDate, PartNote } from "@/features/payments/bill-parts";
import { getAllBills } from "@/features/payments/queries";
import { billText } from "@/features/payments/text";
import { getActiveSemester } from "@/features/schedule/queries";
import { sortBills } from "@/lib/academic/bills";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("payments");

const FILTERS = ["overdue", "unpaid", "paid"] as const;

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const params = await searchParams;
  const t = await getTranslations("bills");
  const nav = await getTranslations("nav.items");
  const admin = await getTranslations("admin");
  const status = await getTranslations("status.bill");
  const text = await billText();
  const [semester, bills] = await Promise.all([getActiveSemester(), getAllBills()]);
  const all = sortBills(bills);

  const matching = (filter: string) => all.filter((bill) => bill.status === filter);
  const filter = FILTERS.find((value) => value === params.view);
  const query = queryOf(params);
  const found = (filter ? matching(filter) : all).filter((bill) => matches(query, bill.name, bill.nim));
  const { page, pages, shown } = pageOf(found, params);
  const list = { path: "/admin/payments", view: filter ?? "", query };
  const debtors = new Set(all.filter(({ paidAt }) => paidAt === null).map(({ studentId }) => studentId)).size;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <PageHeader title={nav("payments.label")} />
        <p className="max-w-[70ch] text-muted-foreground">{t("simulated")}</p>
        <p>{t("admin.debtors", { count: debtors })}</p>
      </div>
      <AdminPaymentTabs current="bills" />
      {semester ? <BillActions semesterId={semester.id} hasRegistration={semester.term !== "antara"} /> : null}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="md:w-64">
            <LinkSelect
              label={t("admin.filter")}
              value={filter ?? ""}
              options={[
                { value: "", label: t("admin.all", { count: all.length }), href: "/admin/payments" },
                ...FILTERS.map((value) => ({
                  value,
                  label: t("admin.option", { status: status(value), count: matching(value).length }),
                  href: `/admin/payments?view=${value}`,
                })),
              ]}
            />
          </div>
          <SearchForm {...list} />
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {t("admin.found", { count: found.length })}
        </p>
        {shown.length === 0 ? (
          <p className="text-muted-foreground">{all.length === 0 ? t("admin.empty") : admin("empty.search")}</p>
        ) : (
          <DataTable
            label={nav("payments.label")}
            rows={shown}
            rowKey={({ id }) => id}
            columns={[
              {
                key: "student",
                label: t("columns.student"),
                isTitle: true,
                cell: (bill) => (
                  <Person name={bill.name}>
                    {bill.name}
                    <span className="block text-sm font-normal text-muted-foreground tabular-nums">{bill.nim}</span>
                  </Person>
                ),
              },
              {
                key: "bill",
                label: t("columns.bill"),
                cell: (bill) => (
                  <>
                    {t(`kinds.${bill.kind}`)}
                    <span className="block text-sm text-muted-foreground">{text.semester(bill)}</span>
                  </>
                ),
              },
              {
                key: "date",
                label: t("columns.date"),
                isExtra: true,
                needsWidth: true,
                cell: (bill) => <BillDate bill={bill} />,
              },
              {
                key: "status",
                label: t("columns.status"),
                cell: (bill) => <StatusBadge status={`bill.${bill.status}`} />,
              },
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
                cell: (bill) => (
                  <Button asChild variant="outline">
                    <Link
                      href={`/admin/payments/${bill.id}`}
                      aria-label={t("admin.openOne", { bill: t(`kinds.${bill.kind}`), name: bill.name })}
                    >
                      {t("admin.open")}
                    </Link>
                  </Button>
                ),
              },
            ]}
          />
        )}
        <Pager {...list} page={page} pages={pages} />
      </div>
    </div>
  );
}
