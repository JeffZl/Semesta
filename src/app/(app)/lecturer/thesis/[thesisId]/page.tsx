import { navMetadata } from "@/features/admin/page-parts";
import { ThesisDetailPage } from "@/features/thesis/detail-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("thesis");

export default async function Page({ params }: { params: Promise<{ thesisId: string }> }) {
  await requireRole("lecturer");
  return <ThesisDetailPage thesisId={(await params).thesisId} role="lecturer" />;
}
