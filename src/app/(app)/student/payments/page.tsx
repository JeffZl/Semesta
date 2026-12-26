import { getTranslations } from "next-intl/server";

import { navMetadata, type Search } from "@/features/admin/page-parts";
import { StudentScholarships } from "@/features/aid/scholarships";
import { StudentPaymentTabs } from "@/features/aid/tabs";
import { BillsPage } from "@/features/payments/bills-page";
import { getOwnStudentId } from "@/features/records/queries";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("payments");

export default async function Page({ searchParams }: { searchParams: Search }) {
  const profile = await requireRole("student");
  const studentId = await getOwnStudentId(profile.id);
  if (studentId && (await searchParams).view === "scholarships")
    return <StudentScholarships studentId={studentId} />;

  if (studentId)
    return <BillsPage studentId={studentId} path="/student/payments" tabs={<StudentPaymentTabs current="bills" />} />;
  const nav = await getTranslations("nav.items");
  const t = await getTranslations("studentStatus");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">{nav("payments.label")}</h1>
      <p className="text-muted-foreground">{t("noStudent")}</p>
    </div>
  );
}
