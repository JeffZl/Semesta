import { navMetadata } from "@/features/admin/page-parts";
import { InternshipListPage } from "@/features/internship/internship-list";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("internship");

export default async function Page() {
  await requireRole("lecturer");
  return <InternshipListPage role="lecturer" />;
}
