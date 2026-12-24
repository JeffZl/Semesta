import { navMetadata } from "@/features/admin/page-parts";
import { ClassList } from "@/features/learning/class-list";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("classes");

export default async function Page() {
  const profile = await requireRole("lecturer");
  return <ClassList role="lecturer" profileId={profile.id} />;
}
