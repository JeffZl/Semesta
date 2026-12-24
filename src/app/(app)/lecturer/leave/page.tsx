import { navMetadata } from "@/features/admin/page-parts";
import { LeavePage } from "@/features/leave/leave-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("leave");

export default async function Page() {
  await requireRole("lecturer");
  return <LeavePage />;
}
