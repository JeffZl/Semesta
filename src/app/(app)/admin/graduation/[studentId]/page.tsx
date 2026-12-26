import { navMetadata, type Search } from "@/features/admin/page-parts";
import { GraduationPage } from "@/features/graduation/graduation-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("graduation");

type Props = { params: Promise<{ studentId: string }>; searchParams: Search };

export default async function Page({ params, searchParams }: Props) {
  await requireRole("admin");
  const { studentId } = await params;
  return (
    <GraduationPage
      studentId={studentId}
      viewer="admin"
      path={`/admin/graduation/${studentId}`}
      backHref="/admin/graduation"
      searchParams={searchParams}
    />
  );
}
