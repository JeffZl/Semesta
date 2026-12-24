import { navMetadata } from "@/features/admin/page-parts";
import { ChildPage } from "@/features/parents/child-page";
import { RecordPage, type RecordSearch } from "@/features/records/record-page";

export const generateMetadata = navMetadata("grades");

export default function Page({ searchParams }: { searchParams: RecordSearch }) {
  return (
    <ChildPage title="grades">
      {(child, picker) => (
        <RecordPage studentId={child.id} path="/parent/grades" picker={picker} searchParams={searchParams} />
      )}
    </ChildPage>
  );
}
