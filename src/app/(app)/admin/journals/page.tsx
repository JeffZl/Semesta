import { navMetadata } from "@/features/admin/page-parts";
import { JournalOverviewPage } from "@/features/journal/overview-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("journals");

export default async function Page() {
  await requireRole("admin");
  return <JournalOverviewPage />;
}
