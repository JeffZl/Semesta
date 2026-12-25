import { navMetadata } from "@/features/admin/page-parts";
import { StudentServicesPage } from "@/features/services/pages";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("services");

export default async function Page() {
  await requireRole("student");
  return <StudentServicesPage />;
}
