import { navMetadata } from "@/features/admin/page-parts";
import { AdminRelief } from "@/features/aid/relief";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("payments");

export default async function Page() {
  await requireRole("admin");
  return <AdminRelief />;
}
