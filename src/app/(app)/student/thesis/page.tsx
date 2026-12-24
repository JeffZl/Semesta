import { navMetadata } from "@/features/admin/page-parts";
import { getOwnStudentId } from "@/features/records/queries";
import { StudentThesisPage } from "@/features/thesis/student-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("thesis");

export default async function Page() {
  const profile = await requireRole("student");
  return <StudentThesisPage studentId={await getOwnStudentId(profile.id)} />;
}
