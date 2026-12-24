import { navMetadata } from "@/features/admin/page-parts";
import { ThesisListPage } from "@/features/thesis/thesis-list";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("thesis");

export default async function Page() {
  await requireRole("admin");
  return <ThesisListPage role="admin" />;
}
