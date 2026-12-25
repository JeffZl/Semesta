import { getSyllabus } from "@/features/syllabus/queries";
import { renderSyllabusPdf } from "@/features/syllabus/syllabus-pdf";
import { syllabusText } from "@/features/syllabus/text";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";

const refuse = (code: string, status: number) =>
  Response.json({ code }, { status, headers: { "cache-control": "private, no-store" } });

/** The RPS of a class as a PDF, in the visitor's language. The database decides who may read it. */
export async function GET(_request: Request, { params }: { params: Promise<{ classId: string }> }) {
  if (!(await getProfile())) return refuse("not_allowed", 401);
  const syllabus = await getSyllabus((await params).classId);
  if (!syllabus?.content) return refuse("not_found", 404);
  const pdf = await renderSyllabusPdf(await syllabusText(syllabus, syllabus.content));
  return pdfResponse(pdf, `semesta-rps-${syllabus.code}-${syllabus.section}.pdf`.toLowerCase());
}
