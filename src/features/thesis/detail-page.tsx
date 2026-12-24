import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { BackLink } from "@/features/learning/class-frame";

import { getThesis } from "./queries";
import { ThesisView } from "./thesis-view";

/** One thesis for lecturers with a duty in it, and for admins. */
export async function ThesisDetailPage({ thesisId, role }: { thesisId: string; role: "lecturer" | "admin" }) {
  const thesis = await getThesis(thesisId);
  if (!thesis) notFound();
  const t = await getTranslations("thesis");
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={`/${role}/thesis`}>{t("back")}</BackLink>
      <h1 className="text-xl font-bold">{t("ofStudent", { name: thesis.studentName })}</h1>
      <ThesisView thesis={thesis} viewer={role} />
    </div>
  );
}
