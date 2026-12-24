import { navMetadata } from "@/features/admin/page-parts";
import { ScanScreen } from "@/features/attendance/scan-screen";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";

export const generateMetadata = navMetadata("scan");

export default async function Page() {
  await requireRole("student");
  return <ScanScreen canSimulate={env.isDemoMode()} />;
}
