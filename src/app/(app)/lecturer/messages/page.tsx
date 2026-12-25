import { navMetadata } from "@/features/admin/page-parts";
import { InboxPage } from "@/features/messages/messages-pages";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("messages");

export default async function Page() {
  await requireRole("lecturer");
  return <InboxPage role="lecturer" />;
}
