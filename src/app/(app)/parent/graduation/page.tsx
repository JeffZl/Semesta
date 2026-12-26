import { navMetadata, type Search } from "@/features/admin/page-parts";
import { GraduationPage } from "@/features/graduation/graduation-page";
import { ChildPage } from "@/features/parents/child-page";

export const generateMetadata = navMetadata("graduation");

export default function Page({ searchParams }: { searchParams: Search }) {
  return (
    <ChildPage title="graduation">
      {(child, picker) => (
        <GraduationPage
          studentId={child.id}
          viewer="parent"
          path="/parent/graduation"
          picker={picker}
          searchParams={searchParams}
        />
      )}
    </ChildPage>
  );
}
