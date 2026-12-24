import { navMetadata } from "@/features/admin/page-parts";
import { KrsPage } from "@/features/krs/krs-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("krs");

export default async function Page() {
  const profile = await requireRole("student");
  return <KrsPage profileId={profile.id} />;
}
