import { navMetadata } from "@/features/admin/page-parts";
import { ConversationPage } from "@/features/messages/messages-pages";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("messages");

export default async function Page({ params }: { params: Promise<{ personId: string }> }) {
  await requireRole("student");
  return <ConversationPage role="student" personId={(await params).personId} />;
}
