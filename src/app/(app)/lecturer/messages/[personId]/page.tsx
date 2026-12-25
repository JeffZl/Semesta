import { navMetadata } from "@/features/admin/page-parts";
import { ConversationPage } from "@/features/messages/messages-pages";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("messages");

export default async function Page({ params }: { params: Promise<{ personId: string }> }) {
  await requireRole("lecturer");
  return <ConversationPage role="lecturer" personId={(await params).personId} />;
}
