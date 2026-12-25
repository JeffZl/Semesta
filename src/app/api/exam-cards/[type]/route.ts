import { EXAM_TYPES, getOwnExams } from "@/features/exams/queries";
import { examCard } from "@/features/exams/text";
import { getOwnStudentId, getRecord } from "@/features/records/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";
import { renderTablePaper } from "@/lib/pdf/table-paper";

const refuse = (code: string, status: number) =>
  Response.json({ code }, { status, headers: { "cache-control": "private, no-store" } });

/** Kartu Ujian as a PDF. Only for the student who is signed in, so there is no student in the address. */
export async function GET(_: Request, { params }: { params: Promise<{ type: string }> }) {
  const profile = await getProfile();
  if (!profile) return refuse("not_allowed", 401);
  const wanted = (await params).type;
  const type = EXAM_TYPES.find((value) => value === wanted);
  const studentId = profile.role === "student" ? await getOwnStudentId(profile.id) : null;
  if (!type || !studentId) return refuse("not_found", 404);
  const [record, semester, exams] = await Promise.all([
    getRecord(studentId),
    getActiveSemester(),
    getOwnExams(profile.id),
  ]);
  const card = record && semester ? await examCard({ type, student: record.student, semester, exams }) : null;
  if (!record || !card) return refuse("not_found", 404);
  return pdfResponse(await renderTablePaper(card), `semesta-${type}-${record.student.nim}.pdf`);
}
