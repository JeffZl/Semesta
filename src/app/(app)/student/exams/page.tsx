import { navMetadata } from "@/features/admin/page-parts";
import { ExamsPage } from "@/features/exams/exams-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("exams");

export default async function Page() {
  const profile = await requireRole("student");
  return <ExamsPage profileId={profile.id} />;
}
