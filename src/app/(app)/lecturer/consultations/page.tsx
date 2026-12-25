import { navMetadata } from "@/features/admin/page-parts";
import { LecturerConsultationsPage } from "@/features/consultations/pages";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("consultations");

export default async function Page() {
  await requireRole("lecturer");
  return <LecturerConsultationsPage />;
}
