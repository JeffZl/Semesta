import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { BackLink } from "@/features/learning/class-frame";
import { getClass } from "@/features/learning/queries";
import { localized } from "@/i18n/localized";

import { getSyllabus } from "./queries";
import { SyllabusForm } from "./syllabus-form";

export async function EditSyllabusPage({ classId, profileId }: { classId: string; profileId: string }) {
  const [found, syllabus] = await Promise.all([getClass(classId, "lecturer", profileId), getSyllabus(classId)]);
  if (!found || !syllabus || found.kind !== "regular" || syllabus.isFinal) notFound();
  const t = await getTranslations("syllabus");
  const learning = await getTranslations("learning");
  const locale = await getLocale();
  const { content } = syllabus;
  const listPath = `/lecturer/classes/${classId}?tab=syllabus`;
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={listPath}>{t("back")}</BackLink>
      <div>
        <h1 className="text-xl font-bold">{t(content ? "edit" : "create")}</h1>
        <p className="text-muted-foreground">
          {learning("classLine", { code: localized(found.name, locale), section: found.section })}
        </p>
      </div>
      <SyllabusForm
        doneHref={listPath}
        values={{
          classId,
          description: content?.description ?? "",
          outcomes: content?.outcomes.join("\n") ?? "",
          readings: content?.readings.join("\n") ?? "",
          isPublished: content?.isPublished ?? false,
          lectures: found.sessions
            .filter(({ type }) => type === "lecture")
            .map(({ number, topic }) => {
              const plan = content?.sessions.find((row) => row.number === number);
              return { number, topic: topic ?? "", goal: plan?.goal ?? "", activity: plan?.activity ?? "" };
            }),
        }}
      />
    </div>
  );
}
