import { getTranslations } from "next-intl/server";

import { navMetadata } from "@/features/admin/page-parts";
import { getOwnStudentId } from "@/features/records/queries";
import { RecordPage, type RecordSearch } from "@/features/records/record-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("grades");

export default async function Page({ searchParams }: { searchParams: RecordSearch }) {
  const profile = await requireRole("student");
  const studentId = await getOwnStudentId(profile.id);
  if (studentId) return <RecordPage studentId={studentId} path="/student/grades" searchParams={searchParams} />;
  const t = await getTranslations("grades");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold">{t("title")}</h1>
      <p className="text-muted-foreground">{t("empty")}</p>
    </div>
  );
}
