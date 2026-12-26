import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { createPostName } from "@/features/assistants/parts";
import { getAssistantCertificate } from "@/features/assistants/queries";
import { renderPaper } from "@/features/events/certificate-pdf";
import { getOwnStudentId } from "@/features/records/queries";
import { FULL_DATE } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { atJakarta } from "@/lib/academic/dates";
import { getProfile } from "@/lib/auth/session";
import { pdfResponse } from "@/lib/pdf/paper";

const refuse = (code: string, status: number) =>
  Response.json({ code }, { status, headers: { "cache-control": "private, no-store" } });

/** The own certificate of a finished position as a PDF. */
export async function GET(request: Request, { params }: { params: Promise<{ applicationId: string }> }) {
  const profile = await getProfile();
  if (!profile) return refuse("not_allowed", 401);
  const studentId = profile.role === "student" ? await getOwnStudentId(profile.id) : null;
  const certificate = studentId && (await getAssistantCertificate(studentId, (await params).applicationId));
  if (!certificate) return refuse("not_found", 404);

  const t = await getTranslations("assistants");
  const semester = await getTranslations("semester");
  const format = await getFormatter();
  const { name, program, degree, post, hours, year, term, endedOn, code } = certificate;
  const pdf = await renderPaper({
    heading: t(post.classId === null ? "certificate.unit" : "certificate.class"),
    name,
    reason: t("certificate.reason"),
    title: (await createPostName())(post),
    details: [
      `${localized(program, await getLocale())} (${degree})`,
      t("certificate.work", { semester: semester("name", { term: semester(`terms.${term}`), year }), hours }),
      t("certificate.finished", { date: format.dateTime(atJakarta(endedOn, "12:00"), FULL_DATE) }),
    ],
    code,
    origin: new URL(request.url).origin,
  });
  return pdfResponse(pdf, `semesta-asisten-${code.toLowerCase()}.pdf`);
}
