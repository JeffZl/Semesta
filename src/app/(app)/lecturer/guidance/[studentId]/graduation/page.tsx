import { navMetadata, type Search } from "@/features/admin/page-parts";
import { GraduationPage } from "@/features/graduation/graduation-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("graduation");

type Props = { params: Promise<{ studentId: string }>; searchParams: Search };

export default async function Page({ params, searchParams }: Props) {
  await requireRole("lecturer");
  const { studentId } = await params;
  return (
    <GraduationPage
      studentId={studentId}
      viewer="lecturer"
      path={`/lecturer/guidance/${studentId}/graduation`}
      backHref="/lecturer/guidance"
      searchParams={searchParams}
    />
  );
}
