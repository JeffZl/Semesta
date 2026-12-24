import { navMetadata } from "@/features/admin/page-parts";
import { ChildPage } from "@/features/parents/child-page";
import { ChildAttendance } from "@/features/parents/attendance-page";

export const generateMetadata = navMetadata("attendance");

export default function Page() {
  return (
    <ChildPage title="attendance">
      {(child, picker) => <ChildAttendance studentId={child.id} picker={picker} />}
    </ChildPage>
  );
}
