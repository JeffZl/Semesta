import { navMetadata } from "@/features/admin/page-parts";
import { ChildPage } from "@/features/parents/child-page";
import { StatusPage } from "@/features/status/status-page";

export const generateMetadata = navMetadata("status");

export default function Page() {
  return <ChildPage title="status">{(child, picker) => <StatusPage studentId={child.id} picker={picker} />}</ChildPage>;
}
