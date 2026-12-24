import { navMetadata } from "@/features/admin/page-parts";
import { ChildPage } from "@/features/parents/child-page";
import { BillsPage } from "@/features/payments/bills-page";

export const generateMetadata = navMetadata("payments");

export default function Page() {
  return (
    <ChildPage title="payments">
      {(child, picker) => <BillsPage studentId={child.id} path="/parent/payments" picker={picker} />}
    </ChildPage>
  );
}
