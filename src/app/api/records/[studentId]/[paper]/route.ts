import { isKhsWaiting } from "@/features/evaluations/queries";
import { getStudentKrs } from "@/features/krs/queries";
import { krsPaper } from "@/features/krs/text";
import { getRecord } from "@/features/records/queries";
import { renderRecordPdf } from "@/features/records/record-pdf";
import { paperText } from "@/features/records/text";
import { getProfile } from "@/lib/auth/session";
import { getStatusHistory } from "@/features/status/queries";
import { statusPaper } from "@/features/status/text";
import { pdfResponse } from "@/lib/pdf/paper";
import { renderTablePaper } from "@/lib/pdf/table-paper";

type Params = Promise<{ studentId: string; paper: string }>;
const refuse = (code: string, status: number) => Response.json({ code }, { status });

/** A KHS, transcript, approved KRS, or Status Kuliah as a PDF, in the visitor's language. The database decides who may see the student. */
export async function GET(request: Request, { params }: { params: Params }) {
  const profile = await getProfile();
  if (!profile) return refuse("not_allowed", 401);
  const { studentId, paper } = await params;
  if (paper === "status") {
    const history = await getStatusHistory(studentId);
    if (!history || history.rows.length === 0) return refuse("not_found", 404);
    return pdfResponse(await renderTablePaper(await statusPaper(history)), `semesta-status-${history.student.nim}.pdf`);
  }
  if (paper === "krs") {
    const [krs, record] = await Promise.all([getStudentKrs(studentId), getRecord(studentId)]);
    const text = krs && record ? await krsPaper({ ...krs, student: record.student }) : null;
    if (!record || !text) return refuse("not_found", 404);
    return pdfResponse(await renderTablePaper(text), `semesta-krs-${record.student.nim}.pdf`);
  }
  if (paper !== "khs" && paper !== "transcript") return refuse("not_found", 404);

  const record = await getRecord(studentId);
  const wanted = new URL(request.url).searchParams.get("semester");
  const semester = record?.semesters.find(({ id }) => id === wanted);
  if (!record || record.results.length === 0 || (paper === "khs" && !semester)) return refuse("not_found", 404);

  // The same rule as on the page: a student first evaluates the classes of that semester.
  if (paper === "khs" && profile.role === "student" && (await isKhsWaiting(semester!.id))) {
    return refuse("evaluation_needed", 403);
  }

  const pdf = await renderRecordPdf(await paperText(paper, record, semester));
  return pdfResponse(pdf, `semesta-${paper}-${record.student.nim}.pdf`);
}
