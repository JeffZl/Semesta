import { navMetadata } from "@/features/admin/page-parts";
import { getStudentStatuses } from "@/features/status/queries";
import { StatusDialog } from "@/features/status/status-dialogs";
import { StatusPage } from "@/features/status/status-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("status");

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  await requireRole("admin");
  const { studentId } = await params;
  const student = (await getStudentStatuses()).find(({ id }) => id === studentId);
  return (
    <StatusPage studentId={studentId} backHref="/admin/status">
      {student && student.standing !== "graduated" ? <StatusDialog student={student} /> : null}
    </StatusPage>
  );
}
