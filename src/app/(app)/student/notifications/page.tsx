import { navMetadata } from "@/features/admin/page-parts";
import { NotificationsPage } from "@/features/learning/notifications-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("notifications");

export default async function Page() {
  const profile = await requireRole("student");
  return <NotificationsPage profileId={profile.id} role="student" />;
}
