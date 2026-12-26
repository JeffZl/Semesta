import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import type { BillDetail } from "@/features/payments/queries";
import { billText } from "@/features/payments/text";
import { FULL_DATE } from "@/i18n/formats";
import { reliefBlock } from "@/lib/academic/aid";

import { ReliefDialog, ReviewReliefDialogs, WithdrawReliefDialog } from "./dialogs";
import { getAllRelief, getOwnApplications, getReliefOf, type Relief } from "./queries";
import { AdminPaymentTabs } from "./tabs";

/** On the page of a bill: ask for a lower amount, or see how that went. Never for parents. */
export async function BillRelief({ bill, role }: { bill: BillDetail; role: "student" | "admin" }) {
  const t = await getTranslations("aid.relief");
  const errors = await getTranslations("errors.aid");
  const requests = await getReliefOf(bill.id);
  const isOpen = requests.some(({ status }) => status !== "rejected");
  const block =
    role === "admin" || isOpen
      ? null
      : reliefBlock(
          bill,
          (await getOwnApplications(bill.studentId)).some(({ status }) => status === "approved"),
        );
  // After paying there is nothing to ask for. The other reasons are worth a sentence.
  const canAsk = role === "student" && !isOpen && block !== "already_paid" && block !== "part_paid";
  if (requests.length === 0 && !canAsk) return null;
  return (
    <section className="flex max-w-220 flex-col gap-3">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      {canAsk ? (
        block ? (
          <p className="max-w-[70ch] text-muted-foreground">{errors(block)}</p>
        ) : (
          <>
            <p className="max-w-[70ch] text-muted-foreground">{t("intro")}</p>
            <div>
              <ReliefDialog billId={bill.id} />
            </div>
          </>
        )
      ) : null}
      {requests.length > 0 ? (
        <ul className="divide-y rounded-md border bg-surface">
          {requests.map((request) => (
            <ReliefRow key={request.id} request={request} role={role} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

type RowProps = { request: Relief; role: "student" | "admin"; isInList?: boolean };

async function ReliefRow({ request, role, isInList = false }: RowProps) {
  const t = await getTranslations("aid");
  const bills = await getTranslations("bills");
  const format = await getFormatter();
  const text = await billText();
  const { id, billId, name, nim, status, amount, note, reason, sentAt, decidedAt, cost } = request;
  return (
    <li className="flex flex-col gap-3 p-4 md:p-6">
      {isInList ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <Person name={name}>
            {name}
            <span className="block text-sm font-normal text-muted-foreground tabular-nums">{nim}</span>
          </Person>
          <StatusBadge status={`aid.${status}`} />
        </div>
      ) : (
        <div>
          <StatusBadge status={`aid.${status}`} />
        </div>
      )}
      {isInList ? (
        <p className="tabular-nums">
          {t("relief.line", {
            bill: bills(`kinds.${request.kind}`),
            semester: text.semester(request),
            amount: text.money(cost),
          })}
        </p>
      ) : null}
      {amount !== null ? <p className="font-medium">{t("relief.lowered", { amount: text.money(amount) })}</p> : null}
      <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{reason}</p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {decidedAt
          ? t("decidedOn", { date: format.dateTime(new Date(decidedAt), FULL_DATE) })
          : t("sentOn", { date: format.dateTime(new Date(sentAt), FULL_DATE) })}
      </p>
      {note ? <p className="max-w-[70ch] [overflow-wrap:anywhere]">{t("noteLine", { note })}</p> : null}
      {status === "submitted" && role === "student" ? (
        <>
          <p className="max-w-[70ch] text-muted-foreground">{t("relief.payHint")}</p>
          <div>
            <WithdrawReliefDialog id={id} />
          </div>
        </>
      ) : null}
      {role === "admin" && (status === "submitted" || isInList) ? (
        <div className="flex flex-wrap gap-2">
          {status === "submitted" ? <ReviewReliefDialogs id={id} name={name} cost={text.money(cost)} /> : null}
          {isInList ? (
            <Button asChild variant="outline">
              <Link
                href={`/admin/payments/${billId}`}
                aria-label={bills("admin.openOne", { bill: bills(`kinds.${request.kind}`), name })}
              >
                {bills("admin.open")}
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

const DECIDED_SHOWN = 20;

/** Keringanan for admins: what waits, the oldest first, and what was decided lately. */
export async function AdminRelief() {
  const t = await getTranslations("aid");
  const nav = await getTranslations("nav.items");
  const requests = await getAllRelief();
  const parts = [
    {
      title: t("review.waiting"),
      empty: t("review.nothing"),
      list: requests.filter(({ status }) => status === "submitted"),
    },
    {
      title: t("review.decided"),
      empty: t("review.nothingDecided"),
      list: requests
        .filter(({ decidedAt }) => decidedAt !== null)
        .toSorted((a, b) => b.decidedAt!.localeCompare(a.decidedAt!))
        .slice(0, DECIDED_SHOWN),
    },
  ];
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-bold">{nav("payments.label")}</h1>
          <p className="max-w-[70ch] text-muted-foreground">{t("relief.adminIntro")}</p>
        </div>
        <AdminPaymentTabs current="relief" />
      </div>
      {parts.map(({ title, empty, list }) => (
        <section key={title} className="flex max-w-220 flex-col gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          {list.length === 0 ? (
            <p className="text-muted-foreground">{empty}</p>
          ) : (
            <ul className="divide-y rounded-md border bg-surface">
              {list.map((request) => (
                <ReliefRow key={request.id} request={request} role="admin" isInList />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
