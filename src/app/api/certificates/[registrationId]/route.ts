import { renderCertificate } from "@/features/events/certificate-pdf";
import { getCertificate } from "@/features/events/queries";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";

const refuse = (code: string, status: number) =>
  Response.json({ code }, { status, headers: { "cache-control": "private, no-store" } });

/** The certificate as a PDF. Row Level Security decides who may read the registration. */
export async function GET(request: Request, { params }: { params: Promise<{ registrationId: string }> }) {
  if (!(await getProfile())) return refuse("not_allowed", 401);
  const certificate = await getCertificate((await params).registrationId, new Date());
  if (!certificate) return refuse("not_found", 404);
  const pdf = await renderCertificate(certificate, new URL(request.url).origin);
  return pdfResponse(pdf, `semesta-certificate-${certificate.code.toLowerCase()}.pdf`);
}
