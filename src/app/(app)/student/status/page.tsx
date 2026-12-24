import { getTranslations } from "next-intl/server";

import { navMetadata } from "@/features/admin/page-parts";
import { StatusPage } from "@/features/status/status-page";
import { getOwnStudentId } from "@/features/records/queries";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("status");

export default async function Page() {
  const profile = await requireRole("student");
  const studentId = await getOwnStudentId(profile.id);
  if (studentId) return <StatusPage studentId={studentId} />;
  const nav = await getTranslations("nav.items");
  const t = await getTranslations("studentStatus");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">{nav("status.label")}</h1>
      <p className="text-muted-foreground">{t("noStudent")}</p>
    </div>
  );
}
