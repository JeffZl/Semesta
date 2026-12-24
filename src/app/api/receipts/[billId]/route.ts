import { getBill } from "@/features/payments/queries";
import { receiptPaper } from "@/features/payments/text";
import { getRecord } from "@/features/records/queries";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";
import { renderTablePaper } from "@/lib/pdf/table-paper";

const refuse = (code: string, status: number) => Response.json({ code }, { status });

/** The receipt of a paid bill as a PDF. Row Level Security decides who may see the bill. */
export async function GET(_request: Request, { params }: { params: Promise<{ billId: string }> }) {
  if (!(await getProfile())) return refuse("not_allowed", 401);
  const bill = await getBill((await params).billId);
  const record = bill?.payment ? await getRecord(bill.studentId) : null;
  const paper = bill && record ? await receiptPaper(bill, record.student) : null;
  if (!paper) return refuse("not_found", 404);
  return pdfResponse(await renderTablePaper(paper), `semesta-${bill!.payment!.receiptNumber.toLowerCase()}.pdf`);
}
