import { navMetadata, type Search } from "@/features/admin/page-parts";
import { DeciderAssistants } from "@/features/assistants/pages";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("assistants");

export default async function Page({ searchParams }: { searchParams: Search }) {
  const profile = await requireRole("lecturer");
  return <DeciderAssistants role="lecturer" profileId={profile.id} view={(await searchParams).view} />;
}
