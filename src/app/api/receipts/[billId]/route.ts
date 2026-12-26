import { getBill } from "@/features/payments/queries";
import { receiptPaper } from "@/features/payments/text";
import { getRecord } from "@/features/records/queries";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";
import { renderTablePaper } from "@/lib/pdf/table-paper";

const refuse = (code: string, status: number) => Response.json({ code }, { status });

/** The receipt of one payment as a PDF. `part` names one of the parts. Row Level Security decides who may see it. */
export async function GET(request: Request, { params }: { params: Promise<{ billId: string }> }) {
  if (!(await getProfile())) return refuse("not_allowed", 401);
  const part = new URL(request.url).searchParams.get("part");
  const bill = await getBill((await params).billId);
  const payment = bill?.payments.find((row) => String(row.part ?? "") === (part ?? ""));
  const record = bill && payment ? await getRecord(bill.studentId) : null;
  if (!bill || !payment || !record) return refuse("not_found", 404);
  const paper = await receiptPaper(bill, payment, record.student);
  return pdfResponse(await renderTablePaper(paper), `semesta-${payment.receiptNumber.toLowerCase()}.pdf`);
}
