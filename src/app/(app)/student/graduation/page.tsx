import { getTranslations } from "next-intl/server";

import { navMetadata, type Search } from "@/features/admin/page-parts";
import { GraduationPage } from "@/features/graduation/graduation-page";
import { getOwnStudentId } from "@/features/records/queries";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("graduation");

export default async function Page({ searchParams }: { searchParams: Search }) {
  const profile = await requireRole("student");
  const studentId = await getOwnStudentId(profile.id);
  if (studentId)
    return (
      <GraduationPage studentId={studentId} viewer="student" path="/student/graduation" searchParams={searchParams} />
    );
  const t = await getTranslations("graduation");
  const nav = await getTranslations("nav.items");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold">{nav("graduation.label")}</h1>
      <p className="max-w-[70ch] text-muted-foreground">{t("noStudent")}</p>
    </div>
  );
}
