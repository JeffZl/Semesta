import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { navMetadata } from "@/features/admin/page-parts";
import { getEvaluationResults } from "@/features/evaluations/queries";
import { EvaluationResult } from "@/features/evaluations/result";
import { BackLink } from "@/features/learning/class-frame";
import { localized } from "@/i18n/localized";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("evaluations");

export default async function Page({ params }: { params: Promise<{ classId: string }> }) {
  await requireRole("admin");
  const { classId } = await params;
  const result = (await getEvaluationResults()).find((row) => row.classId === classId);
  if (!result) notFound();
  const t = await getTranslations("evaluations");
  const learning = await getTranslations("learning");
  const names = await getTranslations("semester");
  const locale = await getLocale();
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={`/admin/evaluations?semester=${result.semesterId}`}>{t("back")}</BackLink>
      <div>
        <h1 className="text-xl font-bold">{localized(result.course, locale)}</h1>
        <p className="text-muted-foreground">
          {learning("classLine", { code: result.code, section: result.section })}
          <span className="block">{result.lecturer}</span>
          <span className="block">{names("name", { term: names(`terms.${result.term}`), year: result.year })}</span>
        </p>
      </div>
      <EvaluationResult result={result} />
    </div>
  );
}
