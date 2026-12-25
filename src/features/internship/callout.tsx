import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { localized } from "@/i18n/localized";
import { internshipTasks, nextInternshipAction } from "@/lib/academic/internship";

import { getInternships, getOpenEnrollments } from "./queries";

type Line = { key: string; text: string; href: string; action: string };

/** On the home pages: what the student has to do, or how many internships wait for the lecturer. Often nothing. */
export async function InternshipCallout({
  role,
  studentId,
}: {
  role: "student" | "lecturer";
  studentId: string | null;
}) {
  const t = await getTranslations("internship.home");
  const lines = role === "student" ? await studentLines(studentId) : await lecturerLines();
  if (lines.length === 0) return null;
  return (
    <section aria-label={t("label")} className="divide-y rounded-md border bg-surface">
      {lines.map((line) => (
        <div key={line.key} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
          <p className="max-w-[70ch]">{line.text}</p>
          <Button asChild className="self-start md:self-auto">
            <Link href={line.href}>{line.action}</Link>
          </Button>
        </div>
      ))}
    </section>
  );
}

async function studentLines(studentId: string | null): Promise<Line[]> {
  const t = await getTranslations("internship.home");
  const locale = await getLocale();
  if (!studentId) return [];
  const [internships, open] = await Promise.all([getInternships(), getOpenEnrollments(studentId)]);
  return [
    ...open.map(({ id, kind }) => ({
      key: id,
      text: t("propose"),
      href: `/student/internship?course=${kind}`,
      action: t("proposeAction"),
    })),
    ...internships.flatMap(({ id, kind, course, facts }) => {
      const next = nextInternshipAction(facts);
      if (next !== "change_place" && next !== "upload_report") return [];
      return [
        {
          key: id,
          text: t(next, { course: localized(course, locale) }),
          href: `/student/internship?course=${kind}`,
          action: t("open"),
        },
      ];
    }),
  ];
}

async function lecturerLines(): Promise<Line[]> {
  const t = await getTranslations("internship.home");
  const count = (await getInternships()).filter(({ facts, duty }) => internshipTasks(facts, duty).length > 0).length;
  if (count === 0) return [];
  return [{ key: "waiting", text: t("waiting", { count }), href: "/lecturer/internship", action: t("review") }];
}
