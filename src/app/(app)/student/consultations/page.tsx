import { navMetadata } from "@/features/admin/page-parts";
import { StudentConsultationsPage } from "@/features/consultations/pages";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("consultations");

export default async function Page() {
  const profile = await requireRole("student");
  return <StudentConsultationsPage profileId={profile.id} />;
}
