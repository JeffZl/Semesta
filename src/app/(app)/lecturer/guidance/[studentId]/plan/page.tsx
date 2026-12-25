import { navMetadata } from "@/features/admin/page-parts";
import { PlanPage } from "@/features/plan/plan-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("plan");

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  await requireRole("lecturer");
  const { studentId } = await params;
  return <PlanPage studentId={studentId} backHref={`/lecturer/guidance/${studentId}`} />;
}
