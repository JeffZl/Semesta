import { navMetadata } from "@/features/admin/page-parts";
import { ChildPage } from "@/features/parents/child-page";
import { ParentHome } from "@/features/home/parent-home";

export const generateMetadata = navMetadata("summary");

export default function Page() {
  return <ChildPage title="summary">{(child, picker) => <ParentHome child={child} picker={picker} />}</ChildPage>;
}
