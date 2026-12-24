import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { FULL_DATE, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { jakartaDate } from "@/lib/academic/dates";

import { getSession, withOwnStatus } from "./queries";
import { SessionNow } from "./session-now";

type Props = { sessionId: string; canChange: boolean; back?: { href: string; label: string }; schedulePath?: string };

export async function SessionPage({ sessionId, canChange, back, schedulePath }: Props) {
  const found = await getSession(sessionId);
  if (!found) notFound();
  const role = schedulePath?.startsWith("/student") ? "student" : schedulePath ? "lecturer" : undefined;
  const entry = role === "student" ? (await withOwnStatus([found]))[0]! : found;

  const t = await getTranslations("schedule");
  const format = await getFormatter();
  const locale = await getLocale();
  const start = new Date(entry.startsAt);
  const backLink = back ?? { href: `${schedulePath}?date=${jakartaDate(start)}`, label: t("backToSchedule") };

  const facts = [
    [t("facts.day"), format.dateTime(start, { weekday: "long", ...FULL_DATE })],
    [t("facts.time"), format.dateTimeRange(start, new Date(entry.endsAt), TIME)],
    [t("facts.place"), entry.mode === "online" ? t("online") : entry.room],
    [t("facts.lecturer"), entry.lecturerName],
    [t("facts.topic"), entry.topic],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <Button asChild variant="ghost" className="-ml-3 self-start px-3">
        <Link href={backLink.href}>
          <ChevronLeft aria-hidden />
          {backLink.label}
        </Link>
      </Button>
      <div>
        <h1 className="text-xl font-bold">{localized(entry.course, locale)}</h1>
        <p className="text-muted-foreground">
          {t("classLine", {
            section: entry.section,
            session: entry.type === "lecture" ? t("sessionNumber", { number: entry.number }) : t(`type.${entry.type}`),
          })}
        </p>
      </div>
      <dl className="grid gap-x-8 gap-y-3 md:grid-cols-[max-content_1fr]">
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="md:contents">
              <dt className="text-sm text-muted-foreground md:text-base">{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
      </dl>
      {schedulePath ? (
        <Button asChild variant="outline" className="self-start">
          <Link href={schedulePath.replace(/schedule$/, `classes/${entry.classId}`)}>{t("openClass")}</Link>
        </Button>
      ) : null}
      <SessionNow entry={entry} now={new Date().toISOString()} canChange={canChange} role={role} />
    </div>
  );
}
