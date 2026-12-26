import { navMetadata, type Search } from "@/features/admin/page-parts";
import { StudentAssistants } from "@/features/assistants/pages";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("assistants");

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("student");
  return <StudentAssistants view={(await searchParams).view} />;
}
