import { navMetadata } from "@/features/admin/page-parts";
import { AdminScholarships } from "@/features/aid/scholarships";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("payments");

export default async function Page() {
  await requireRole("admin");
  return <AdminScholarships />;
}
