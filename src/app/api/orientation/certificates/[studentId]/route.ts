import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { renderPaper } from "@/features/events/certificate-pdf";
import { getOrientationCertificate } from "@/features/first-year/queries";
import { FULL_DATE } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";

const refuse = (code: string, status: number) =>
  Response.json({ code }, { status, headers: { "cache-control": "private, no-store" } });

/** The certificate of the PKKMB as a PDF. It only exists for someone who came every day. */
export async function GET(request: Request, { params }: { params: Promise<{ studentId: string }> }) {
  if (!(await getProfile())) return refuse("not_allowed", 401);
  const certificate = await getOrientationCertificate((await params).studentId);
  if (!certificate) return refuse("not_found", 404);
  const t = await getTranslations("firstYear.certificate");
  const format = await getFormatter();
  const { name, program, degree, year, issuedAt, code } = certificate;
  const pdf = await renderPaper({
    name,
    reason: t("reason"),
    title: t("title", { year: String(year) }),
    details: [
      `${localized(program, await getLocale())} (${degree})`,
      t("finished", { date: format.dateTime(new Date(issuedAt), FULL_DATE) }),
    ],
    code,
    origin: new URL(request.url).origin,
  });
  return pdfResponse(pdf, `semesta-pkkmb-${code.toLowerCase()}.pdf`);
}
