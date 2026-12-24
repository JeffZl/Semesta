import { Check, X } from "lucide-react";
import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { localized } from "@/i18n/localized";
import { THESIS_MIN_GPA, THESIS_MIN_SKS } from "@/lib/academic/krs";
import { cn } from "@/lib/utils";

import { TitleForm } from "./forms";
import { getTheses, getThesisStart } from "./queries";
import { ThesisView } from "./thesis-view";

/** The student's own thesis. Before it starts: the requirements, and then the title. */
export async function StudentThesisPage({ studentId }: { studentId: string | null }) {
  const nav = await getTranslations("nav.items");
  const [thesis] = await getTheses();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold">{nav("thesis.label")}</h1>
      {thesis ? <ThesisView thesis={thesis} viewer="student" /> : studentId ? <Start studentId={studentId} /> : null}
    </div>
  );
}

async function Start({ studentId }: { studentId: string }) {
  const t = await getTranslations("thesis.start");
  const locale = await getLocale();
  const format = await getFormatter();
  const start = await getThesisStart(studentId);
  if (!start.hasCourse) return <p className="text-muted-foreground">{t("noCourse")}</p>;

  const gpa = (value: number) => format.number(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const requirements = [
    { key: "sks", isMet: start.hasSks, text: t("sks", { have: start.passedSks, need: THESIS_MIN_SKS }) },
    {
      key: "gpa",
      isMet: start.hasGpa,
      text: t("gpa", { have: start.gpa === null ? "-" : gpa(start.gpa), need: gpa(THESIS_MIN_GPA) }),
    },
    ...start.courses.map((course) => ({
      key: course.id,
      isMet: course.isPassed,
      text: t("course", { course: localized(course.name, locale) }),
    })),
  ];
  const isEligible = requirements.every(({ isMet }) => isMet);

  if (start.isEnrolled) {
    return (
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">{t("title")}</h2>
        <p className="max-w-[70ch] text-muted-foreground">{t("titleHint")}</p>
        <TitleForm lecturers={start.lecturers} />
      </section>
    );
  }
  return (
    <section className="flex max-w-160 flex-col gap-4">
      <h2 className="text-lg font-bold">{t("requirements")}</h2>
      <ul className="divide-y rounded-md border bg-surface">
        {requirements.map(({ key, isMet, text }) => (
          <li key={key} className="flex min-h-11 items-center gap-3 px-4 py-3">
            {isMet ? (
              <Check aria-hidden className="size-5 shrink-0 text-present" />
            ) : (
              <X aria-hidden className="size-5 shrink-0 text-absent" />
            )}
            <span className="min-w-0 flex-1">{text}</span>
            <span className={cn("shrink-0 text-sm font-medium", isMet ? "text-present" : "text-absent")}>
              {t(isMet ? "met" : "notMet")}
            </span>
          </li>
        ))}
      </ul>
      <p className="max-w-[70ch]">{t(isEligible ? "eligible" : "notEligible")}</p>
      {isEligible ? (
        <Button asChild className="self-start">
          <Link href="/student/krs">{t("openKrs")}</Link>
        </Button>
      ) : null}
    </section>
  );
}
