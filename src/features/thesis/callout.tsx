import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { TIME } from "@/i18n/formats";
import { jakartaDate } from "@/lib/academic/dates";
import { lecturerTasks, needsSchedule, nextAction, type NextAction } from "@/lib/academic/thesis";

import { getTheses, type Thesis } from "./queries";

/** Steps that the student has to take. For everything else they wait for someone. */
const OWN_ACTIONS: readonly NextAction[] = ["change_title", "meet", "register", "revise", "upload_final"];

const isDefenseToday = ({ defense }: Thesis, now: Date) =>
  defense !== null && defense.result === null && jakartaDate(new Date(defense.startsAt)) === jakartaDate(now);

/** On the home pages: a sidang today, and what waits for this person. Often nothing. */
export async function ThesisCallout({ role }: { role: "student" | "lecturer" | "admin" }) {
  const theses = await getTheses();
  if (theses.length === 0) return null;
  const now = new Date();
  const t = await getTranslations("thesis");
  const format = await getFormatter();
  const time = (moment: string) => format.dateTime(new Date(moment), TIME);
  const lines: { key: string; text: string; href: string; action: string }[] = [];

  for (const thesis of role === "admin" ? [] : theses.filter((item) => isDefenseToday(item, now))) {
    // The coordinator only watches. The panel and the student have to be there.
    if (role === "lecturer" && !thesis.duty.isSupervisor && !thesis.isExaminer) continue;
    lines.push({
      key: thesis.id,
      text: t(role === "student" ? "home.defenseOwn" : "home.defense", {
        name: thesis.studentName,
        from: time(thesis.defense!.startsAt),
        to: time(thesis.defense!.endsAt),
        place: thesis.defense!.room ?? t("defense.online"),
      }),
      href: role === "student" ? "/student/thesis" : `/lecturer/thesis/${thesis.id}`,
      action: t("home.open"),
    });
  }

  if (role === "student") {
    const thesis = theses[0]!;
    const action = nextAction(thesis.facts, now);
    if (lines.length === 0 && (OWN_ACTIONS.includes(action) || !thesis.isRegistered) && action !== "finished") {
      lines.push({
        key: "next",
        text: thesis.isRegistered ? t(`home.next.${action as "meet"}`) : t("notRegistered", { who: t("you") }),
        href: thesis.isRegistered ? "/student/thesis" : "/student/krs",
        action: t(thesis.isRegistered ? "home.open" : "start.openKrs"),
      });
    }
  } else {
    const count = theses.filter(({ facts, duty }) =>
      role === "admin" ? needsSchedule(facts) : lecturerTasks(facts, duty, now).length > 0,
    ).length;
    if (count > 0) {
      lines.push({
        key: "waiting",
        text: t(role === "admin" ? "home.toSchedule" : "home.waiting", { count }),
        href: `/${role}/thesis`,
        action: t("home.review"),
      });
    }
  }
  if (lines.length === 0) return null;
  return (
    <section aria-label={t("home.label")} className="divide-y rounded-md border bg-surface">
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
