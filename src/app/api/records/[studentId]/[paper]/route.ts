import { getRecord } from "@/features/records/queries";
import { renderRecordPdf } from "@/features/records/record-pdf";
import { paperText } from "@/features/records/text";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";

type Params = Promise<{ studentId: string; paper: string }>;
const refuse = (code: string, status: number) => Response.json({ code }, { status });

/** A KHS or transcript as a PDF, in the visitor's language. The database decides who may see the student. */
export async function GET(request: Request, { params }: { params: Params }) {
  if (!(await getProfile())) return refuse("not_allowed", 401);
  const { studentId, paper } = await params;
  if (paper !== "khs" && paper !== "transcript") return refuse("not_found", 404);

  const record = await getRecord(studentId);
  const wanted = new URL(request.url).searchParams.get("semester");
  const semester = record?.semesters.find(({ id }) => id === wanted);
  if (!record || record.results.length === 0 || (paper === "khs" && !semester)) return refuse("not_found", 404);

  const pdf = await renderRecordPdf(await paperText(paper, record, semester));
  return pdfResponse(pdf, `semesta-${paper}-${record.student.nim}.pdf`);
}
