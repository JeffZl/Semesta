import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import type { ClassRole } from "@/features/learning/class-frame";

import { CopyForm } from "./copy-form";
import { DownloadButton } from "./download-button";
import { getSyllabus, getSyllabusSources } from "./queries";
import { SyllabusView } from "./syllabus-view";

/** The RPS of a class. The lecturer writes it, students read it once it is published. */
export async function SyllabusTab({ role, classId }: { role: ClassRole; classId: string }) {
  const t = await getTranslations("syllabus");
  const semester = await getTranslations("semester");
  const syllabus = await getSyllabus(classId);
  if (!syllabus) return null;
  const { content } = syllabus;
  const canEdit = role === "lecturer" && !syllabus.isFinal;
  const editPath = `/lecturer/classes/${classId}/syllabus`;

  if (!content) {
    const sources = canEdit ? await getSyllabusSources(classId, syllabus.courseId) : [];
    return (
      <div className="flex flex-col gap-6">
        <p className="text-muted-foreground">{t(canEdit ? "emptyLecturer" : "empty")}</p>
        {canEdit ? (
          <Button asChild className="self-start">
            <Link href={editPath}>
              <Plus aria-hidden />
              {t("create")}
            </Link>
          </Button>
        ) : null}
        {sources.length > 0 ? (
          <CopyForm
            classId={classId}
            sources={sources.map((source) => ({
              classId: source.classId,
              label: t("source", {
                section: source.section,
                semester: semester("name", { term: semester(`terms.${source.term}`), year: source.year }),
                lecturer: source.lecturerName,
              }),
            }))}
          />
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {content.isPublished ? null : (
        <p className="max-w-[70ch] rounded-md border border-dashed border-muted-foreground px-4 py-3">
          {t("draftNote")}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {canEdit ? (
          <Button asChild>
            <Link href={editPath}>
              <Pencil aria-hidden />
              {t("edit")}
            </Link>
          </Button>
        ) : null}
        <DownloadButton classId={classId} />
      </div>
      <SyllabusView syllabus={syllabus} content={content} />
    </div>
  );
}
