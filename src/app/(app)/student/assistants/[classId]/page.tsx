import { navMetadata, type Search } from "@/features/admin/page-parts";
import { ClassPage } from "@/features/learning/class-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("assistants");

type Props = { params: Promise<{ classId: string }>; searchParams: Search };

export default async function Page({ params, searchParams }: Props) {
  const profile = await requireRole("student");
  const [{ classId }, { tab }] = await Promise.all([params, searchParams]);
  return <ClassPage role="assistant" profileId={profile.id} classId={classId} tab={tab} />;
}
