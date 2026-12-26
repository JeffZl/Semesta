import { Check, X } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { TabLinks } from "@/components/tab-links";
import { Button } from "@/components/ui/button";
import { StudentMbkm } from "@/features/mbkm/pages";
import { localized } from "@/i18n/localized";

import { PlaceForm } from "./dialogs";
import { InternshipView } from "./internship-view";
import { getOwnInternships, type OwnInternship } from "./queries";

/** What the student is busy with: a place to propose, or an internship that is not finished. */
const isRunning = ({ enrollmentId, internship }: OwnInternship) =>
  enrollmentId !== null || (internship !== null && internship.facts.status !== "finished");

type Props = { studentId: string | null; wanted: string | string[] | undefined };

/** Kerja Praktik, Kuliah Kerja Nyata, and MBKM, one tab each. Opens with the one that is going on. */
export async function StudentInternshipPage({ studentId, wanted }: Props) {
  const t = await getTranslations("internship");
  const nav = await getTranslations("nav.items");
  const locale = await getLocale();
  const courses = studentId ? await getOwnInternships(studentId) : [];
  const isMbkm = studentId !== null && wanted === "mbkm";
  const mbkm = await getTranslations("mbkm");
  const current = courses.find(({ kind }) => kind === wanted) ?? courses.find(isRunning) ?? courses[0];
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold">{nav("internship.label")}</h1>
      {studentId ? (
        <TabLinks
          label={t("courses")}
          current={isMbkm ? "mbkm" : (current?.kind ?? "")}
          options={[
            ...courses.map(({ kind, name }) => ({
              value: kind,
              label: localized(name, locale),
              href: `/student/internship?course=${kind}`,
            })),
            { value: "mbkm", label: mbkm("tab"), href: "/student/internship?course=mbkm" },
          ]}
        />
      ) : null}
      {isMbkm ? (
        <StudentMbkm studentId={studentId} />
      ) : current ? (
        <>
          {current.enrollmentId ? (
            <section className="flex flex-col gap-4">
              <h2 className="text-lg font-bold">{t("start.title")}</h2>
              <p className="max-w-[70ch] text-muted-foreground">{t("start.titleHint")}</p>
              <PlaceForm key={current.enrollmentId} enrollmentId={current.enrollmentId} />
            </section>
          ) : current.internship ? (
            <InternshipView key={current.internship.id} internship={current.internship} viewer="student" />
          ) : (
            <Requirement course={current} />
          )}
        </>
      ) : (
        <p className="text-muted-foreground">{t("start.noCourse")}</p>
      )}
    </div>
  );
}

async function Requirement({ course }: { course: OwnInternship }) {
  const t = await getTranslations("internship.start");
  const locale = await getLocale();
  const name = localized(course.name, locale);
  const isMet = course.passedSks >= course.neededSks;
  const Icon = isMet ? Check : X;
  return (
    <section className="flex max-w-160 flex-col gap-4">
      <h2 className="text-lg font-bold">{t("requirement", { course: name })}</h2>
      <p className="flex min-h-11 items-center gap-3 rounded-md border bg-surface px-4 py-3">
        <Icon aria-hidden className={isMet ? "size-5 shrink-0 text-present" : "size-5 shrink-0 text-absent"} />
        <span className="min-w-0 flex-1">{t("sks", { have: course.passedSks, need: course.neededSks })}</span>
        <span className={isMet ? "text-sm font-medium text-present" : "text-sm font-medium text-absent"}>
          {t(isMet ? "met" : "notMet")}
        </span>
      </p>
      <p className="max-w-[70ch]">{t(isMet ? "eligible" : "notEligible", { course: name })}</p>
      <div>
        <h3 className="font-bold">{t("how")}</h3>
        <ol className="list-decimal pl-5">
          {(["place", "logbook", "report", "grade"] as const).map((step) => (
            <li key={step} className="py-1">
              {t(`steps.${step}`)}
            </li>
          ))}
        </ol>
      </div>
      {isMet ? (
        <Button asChild className="self-start">
          <Link href="/student/krs">{t("openKrs")}</Link>
        </Button>
      ) : null}
    </section>
  );
}
