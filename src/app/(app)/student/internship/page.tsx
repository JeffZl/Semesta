import { navMetadata } from "@/features/admin/page-parts";
import { StudentInternshipPage } from "@/features/internship/student-page";
import { getOwnStudentId } from "@/features/records/queries";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("internship");

type Props = { searchParams: Promise<{ course?: string | string[] }> };

export default async function Page({ searchParams }: Props) {
  const profile = await requireRole("student");
  return <StudentInternshipPage studentId={await getOwnStudentId(profile.id)} wanted={(await searchParams).course} />;
}
