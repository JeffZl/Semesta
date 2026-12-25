import { navMetadata } from "@/features/admin/page-parts";
import { NewMessagePage } from "@/features/messages/messages-pages";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("messages");

export default async function Page() {
  await requireRole("lecturer");
  return <NewMessagePage role="lecturer" />;
}
