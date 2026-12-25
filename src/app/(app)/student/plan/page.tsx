import { getTranslations } from "next-intl/server";

import { navMetadata } from "@/features/admin/page-parts";
import { PlanPage } from "@/features/plan/plan-page";
import { getOwnStudentId } from "@/features/records/queries";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("plan");

export default async function Page() {
  const profile = await requireRole("student");
  const studentId = await getOwnStudentId(profile.id);
  if (studentId) return <PlanPage studentId={studentId} />;
  const t = await getTranslations("plan");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">{t("title")}</h1>
      <p className="text-muted-foreground">{t("noStudent")}</p>
    </div>
  );
}
