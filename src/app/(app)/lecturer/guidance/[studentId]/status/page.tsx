import { navMetadata } from "@/features/admin/page-parts";
import { StatusPage } from "@/features/status/status-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("status");

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  await requireRole("lecturer");
  const { studentId } = await params;
  return <StatusPage studentId={studentId} backHref={`/lecturer/guidance/${studentId}`} />;
}
