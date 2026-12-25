import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { BackLink } from "@/features/learning/class-frame";
import { localized } from "@/i18n/localized";

import { DownloadButton } from "./download-button";
import { getSyllabus } from "./queries";
import { SyllabusView } from "./syllabus-view";

/** For a student who is still choosing classes, so before they are in this one. */
export async function SyllabusPage({ classId }: { classId: string }) {
  const syllabus = await getSyllabus(classId);
  if (!syllabus?.content) notFound();
  const t = await getTranslations("syllabus");
  const learning = await getTranslations("learning");
  const locale = await getLocale();
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/student/krs">{t("backToKrs")}</BackLink>
      <div>
        <h1 className="text-xl font-bold">{t("heading", { course: localized(syllabus.name, locale) })}</h1>
        <p className="text-muted-foreground">
          {learning("classLine", { code: syllabus.code, section: syllabus.section })}
          <span className="block">{syllabus.lecturerName}</span>
        </p>
      </div>
      <div className="flex">
        <DownloadButton classId={classId} />
      </div>
      <SyllabusView syllabus={syllabus} content={syllabus.content} />
    </div>
  );
}
