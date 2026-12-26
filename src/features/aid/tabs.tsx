import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { TabLinks } from "@/components/tab-links";
import { Button } from "@/components/ui/button";

import { countWaitingAid } from "./queries";

const STUDENT = { bills: "/student/payments", scholarships: "/student/payments?view=scholarships" } as const;
const ADMIN = {
  bills: "/admin/payments",
  scholarships: "/admin/payments/scholarships",
  relief: "/admin/payments/relief",
} as const;

export async function StudentPaymentTabs({ current }: { current: keyof typeof STUDENT }) {
  const t = await getTranslations("aid.tabs");
  return (
    <TabLinks
      label={t("label")}
      current={current}
      options={(["bills", "scholarships"] as const).map((value) => ({ value, label: t(value), href: STUDENT[value] }))}
    />
  );
}

/** With how many wait for a decision. */
export async function AdminPaymentTabs({ current }: { current: keyof typeof ADMIN }) {
  const t = await getTranslations("aid.tabs");
  const waiting = { bills: 0, ...(await countWaitingAid()) };
  return (
    <TabLinks
      label={t("label")}
      current={current}
      options={(["bills", "scholarships", "relief"] as const).map((value) => ({
        value,
        label: waiting[value] > 0 ? t("waiting", { name: t(value), count: waiting[value] }) : t(value),
        href: ADMIN[value],
      }))}
    />
  );
}

/** On the admin's home page. Often nothing. */
export async function AidCallout() {
  const { scholarships, relief } = await countWaitingAid();
  if (scholarships + relief === 0) return null;
  const t = await getTranslations("aid");
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p>{t("home", { count: scholarships + relief })}</p>
      <Button asChild className="self-start md:self-auto">
        <Link href={scholarships > 0 ? ADMIN.scholarships : ADMIN.relief}>{t("review.open")}</Link>
      </Button>
    </section>
  );
}
