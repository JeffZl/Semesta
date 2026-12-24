import { navMetadata } from "@/features/admin/page-parts";
import { BillPage } from "@/features/payments/bill-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("payments");

export default async function Page({ params }: { params: Promise<{ billId: string }> }) {
  await requireRole("student");
  return <BillPage billId={(await params).billId} role="student" />;
}
