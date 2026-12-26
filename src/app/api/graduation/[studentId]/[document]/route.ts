import { renderGraduationLetter, renderSkpi } from "@/features/graduation/documents-pdf";
import { getPortfolio } from "@/features/graduation/portfolio";
import { getGraduation, getRegistration } from "@/features/graduation/queries";
import { getRecord } from "@/features/records/queries";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";

const refuse = (code: string, status: number) =>
  Response.json({ code }, { status, headers: { "cache-control": "private, no-store" } });

type Params = { params: Promise<{ studentId: string; document: string }> };

/** The graduation letter or the SKPI, for the graduate and admins. The code is on both. */
export async function GET(request: Request, { params }: Params) {
  const profile = await getProfile();
  if (!profile) return refuse("not_allowed", 401);
  // The dosen wali and parents may follow the student, but these papers belong to the graduate.
  if (profile.role !== "student" && profile.role !== "admin") return refuse("not_allowed", 403);
  const { studentId, document } = await params;
  if (document !== "letter" && document !== "skpi") return refuse("not_found", 404);
  if (!(await getGraduation(studentId))) return refuse("not_found", 404);
  const [registration, record] = await Promise.all([getRegistration(studentId), getRecord(studentId)]);
  if (!record || !registration?.result || !registration.decidedAt) return refuse("not_found", 404);

  const input = {
    student: record.student,
    decidedAt: registration.decidedAt,
    result: registration.result,
    origin: new URL(request.url).origin,
  };
  const pdf =
    document === "letter"
      ? await renderGraduationLetter(input)
      : await renderSkpi({ ...input, portfolio: await getPortfolio(studentId) });
  return pdfResponse(pdf, `semesta-${document}-${input.result.code.toLowerCase()}.pdf`);
}
