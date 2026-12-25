import { navMetadata } from "@/features/admin/page-parts";
import { InternshipDetailPage } from "@/features/internship/detail-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("internship");

export default async function Page({ params }: { params: Promise<{ internshipId: string }> }) {
  await requireRole("lecturer");
  return <InternshipDetailPage internshipId={(await params).internshipId} role="lecturer" />;
}
