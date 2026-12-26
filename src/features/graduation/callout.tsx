import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { ceremonyState, periodState } from "@/lib/academic/graduation";

import { getCandidates, getCeremonies, getGraduation, getPeriod, getWaitingClaims, hasAnsweredTracer } from "./queries";

type Line = { text: string; href: string; action: string };

/** Only the step that the student can take now. For everything else there is the page. */
async function studentLine(studentId: string): Promise<Line | null> {
  const t = await getTranslations("graduation.home");
  const progress = await getGraduation(studentId);
  if (!progress) return null;
  const now = new Date();
  if (progress.status !== "graduated") {
    const canRegister =
      progress.isReady && progress.registration !== "submitted" && periodState(await getPeriod(), now) === "open";
    return canRegister ? { text: t("register"), href: "/student/graduation?view=yudisium", action: t("open") } : null;
  }
  const ceremonies = await getCeremonies(studentId);
  const states = ceremonies.map((ceremony) => ceremonyState(ceremony, ceremony.own, now));
  const href = "/student/graduation?view=ceremony";
  if (states.includes("check_in")) return { text: t("checkIn"), href, action: t("open") };
  if (ceremonies.every(({ own }) => own === null) && states.includes("open"))
    return { text: t("ceremony"), href, action: t("open") };
  return (await hasAnsweredTracer())
    ? null
    : { text: t("tracer"), href: "/student/graduation?view=yudisium", action: t("open") };
}

/** On the home pages: what this person can do about a graduation now. Often nothing. */
export async function GraduationCallout(props: { role: "student"; studentId: string | null } | { role: Decider }) {
  const line =
    props.role === "student" ? props.studentId && (await studentLine(props.studentId)) : await waiting(props.role);
  if (!line) return null;
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p className="max-w-[70ch]">{line.text}</p>
      <Button asChild className="self-start md:self-auto">
        <Link href={line.href}>{line.action}</Link>
      </Button>
    </section>
  );
}

type Decider = "lecturer" | "admin";
async function waiting(role: Decider): Promise<Line | null> {
  const t = await getTranslations("graduation.home");
  const count =
    role === "lecturer"
      ? (await getWaitingClaims()).length
      : (await getCandidates()).filter(({ registration }) => registration === "submitted").length;
  if (count === 0) return null;
  return role === "lecturer"
    ? { text: t("claims", { count }), href: "/lecturer/guidance#points", action: t("review") }
    : { text: t("registrations", { count }), href: "/admin/graduation", action: t("review") };
}
