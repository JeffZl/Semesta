import { getRecord } from "@/features/records/queries";
import { renderLetter } from "@/features/services/letter-pdf";
import { LETTER_KINDS } from "@/features/services/kinds";
import { getRequests } from "@/features/services/queries";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";

const refuse = (code: string, status: number) =>
  Response.json({ code }, { status, headers: { "cache-control": "private, no-store" } });

/** An approved letter as a PDF. The database gives only the student and admins the code. */
export async function GET(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  if (!(await getProfile())) return refuse("not_allowed", 401);
  const { requestId } = await params;
  const letter = (await getRequests()).find(({ id }) => id === requestId);
  const kind = LETTER_KINDS.find((value) => value === letter?.kind);
  if (!kind || !letter?.code || !letter.decidedAt) return refuse("not_found", 404);
  const record = await getRecord(letter.studentId);
  if (!record) return refuse("not_found", 404);
  const { code, decidedAt } = letter;
  const pdf = await renderLetter({ ...letter, kind, code, decidedAt }, record.student, new URL(request.url).origin);
  return pdfResponse(pdf, `semesta-letter-${code.toLowerCase()}.pdf`);
}
