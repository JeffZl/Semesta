import { Download, ScanLine } from "lucide-react";
import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { FULL_DATE, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { dayState, ORIENTATION_POINTS } from "@/lib/academic/first-year";

import { getCheckIns, getDays, getOwnGroup, type FirstYear, type OrientationDay } from "./queries";

/** When, where, and what to prepare. For the student and for admins. */
export async function dayFacts(day: OrientationDay) {
  const t = await getTranslations("firstYear.day");
  const format = await getFormatter();
  const time = (moment: string) => format.dateTime(new Date(moment), TIME);
  return [
    {
      key: "date",
      label: t("date"),
      value: format.dateTime(new Date(day.startsAt), { weekday: "long", ...FULL_DATE }),
    },
    { key: "time", label: t("time"), value: `${time(day.startsAt)} – ${time(day.endsAt)}` },
    { key: "location", label: t("location"), value: day.location },
    { key: "bring", label: t("bring"), value: day.bring },
    { key: "wear", label: t("wear"), value: day.wear },
  ].filter(({ value }) => value !== "");
}

/** The PKKMB of one student: every day, the own gugus, and the certificate. */
export async function Orientation({ own }: { own: FirstYear }) {
  const t = await getTranslations("firstYear.orientation");
  const [days, checkIns] = await Promise.all([getDays(), getCheckIns(own.id)]);
  const now = new Date();
  // What comes next is what someone looks for, so days that are over go to the end.
  const isOver = ({ endsAt }: OrientationDay) => now >= new Date(endsAt);
  const lists = [
    { key: "next", days: days.filter((day) => !isOver(day)) },
    { key: "over", days: days.filter(isOver) },
  ] as const;
  return (
    <div className="flex flex-col gap-8">
      <p className="max-w-[70ch] text-muted-foreground">{t("intro")}</p>
      {days.length === 0 ? <p className="text-muted-foreground">{t("noDays")}</p> : null}
      {lists.map(({ key, days: shown }) =>
        shown.length > 0 ? (
          <section key={key} className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t(key)}</h2>
            <ol className="divide-y rounded-md border bg-surface">
              {shown.map((day) => (
                <DayRow
                  key={day.id}
                  day={day}
                  checkedInAt={checkIns.get(day.id) ?? null}
                  now={now}
                  isShort={key === "over"}
                />
              ))}
            </ol>
          </section>
        ) : null,
      )}
      <CertificateSection own={own} />
      <GroupSection />
    </div>
  );
}

type RowProps = {
  day: OrientationDay;
  checkedInAt: string | null;
  now: Date;
  /** Afterwards nobody needs to know what to bring. */
  isShort: boolean;
};

async function DayRow({ day, checkedInAt, now, isShort }: RowProps) {
  const t = await getTranslations("firstYear.orientation");
  const state = dayState(day, checkedInAt, now);
  const facts = (await dayFacts(day)).filter(({ key }) => !isShort || key === "date");
  return (
    <li className="flex flex-col gap-3 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="min-w-0 font-bold [overflow-wrap:anywhere]">{day.title}</h3>
        <StatusBadge status={`event.${state}`} />
      </div>
      <dl className="flex flex-col gap-2">
        {facts.map(({ key, label, value }) => (
          <div key={key} className="flex flex-col md:flex-row md:gap-4">
            <dt className="text-sm text-muted-foreground md:w-40 md:shrink-0 md:text-base">{label}</dt>
            <dd className="min-w-0 [overflow-wrap:anywhere] whitespace-pre-line tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {state === "check_in" ? (
        <Button asChild className="self-start">
          <Link href={`/student/scan?day=${day.id}`}>
            <ScanLine aria-hidden />
            {t("scan")}
          </Link>
        </Button>
      ) : null}
    </li>
  );
}

async function CertificateSection({ own }: { own: FirstYear }) {
  const t = await getTranslations("firstYear.orientation");
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("certificate")}</h2>
      <p className="max-w-[70ch]">
        {t(own.code ? "certificateReady" : "certificateLater", { points: ORIENTATION_POINTS })}
      </p>
      {own.code ? (
        <Button asChild variant="outline" className="self-start">
          <a href={`/api/orientation/certificates/${own.id}`} download>
            <Download aria-hidden />
            {t("download")}
          </a>
        </Button>
      ) : null}
    </section>
  );
}

async function GroupSection() {
  const t = await getTranslations("firstYear.orientation");
  const locale = await getLocale();
  const group = await getOwnGroup();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{group ? t("group", { number: group.number }) : t("ownGroup")}</h2>
      {group ? (
        <>
          <p className="max-w-[70ch] text-muted-foreground">{t("groupHint")}</p>
          <div className="rounded-md border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4 font-medium">
              {group.mentor ? (
                <Person name={group.mentor.name} detail={localized(group.mentor.program, locale)} />
              ) : (
                <span>{t("noMentor")}</span>
              )}
              <span className="text-sm font-normal text-muted-foreground">{t("mentor")}</span>
            </div>
            <ul className="grid gap-x-8 gap-y-3 p-4 md:grid-cols-2">
              {group.members.map((member, index) => (
                <li key={`${index} ${member.name}`}>
                  <Person name={member.name} detail={localized(member.program, locale)} />
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <p className="text-muted-foreground">{t("noGroup")}</p>
      )}
    </section>
  );
}
