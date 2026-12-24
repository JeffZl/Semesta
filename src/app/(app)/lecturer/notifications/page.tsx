import { navMetadata } from "@/features/admin/page-parts";
import { NotificationsPage } from "@/features/learning/notifications-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("notifications");

export default async function Page() {
  const profile = await requireRole("lecturer");
  return <NotificationsPage profileId={profile.id} role="lecturer" />;
}
