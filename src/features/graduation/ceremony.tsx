import { ScanLine } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { FULL_DATE, TIME } from "@/i18n/formats";
import { canChangeSeat, ceremonyState } from "@/lib/academic/graduation";

import { CancelSeatDialog, SeatDialog } from "./dialogs";
import type { Ceremony } from "./queries";

/** When and where, for the student and for admins. */
export async function ceremonyFacts(ceremony: Ceremony) {
  const t = await getTranslations("graduation.ceremony");
  const format = await getFormatter();
  const time = (moment: string) => format.dateTime(new Date(moment), TIME);
  return [
    {
      key: "date",
      label: t("date"),
      value: format.dateTime(new Date(ceremony.startsAt), { weekday: "long", ...FULL_DATE }),
    },
    { key: "time", label: t("time"), value: `${time(ceremony.startsAt)} – ${time(ceremony.endsAt)}` },
    { key: "location", label: t("location"), value: ceremony.location },
    {
      key: "seats",
      label: t("seats"),
      value: t("seatsTaken", { taken: ceremony.taken, quota: ceremony.quota }),
    },
    {
      key: "closes",
      label: t("closes"),
      value: format.dateTime(new Date(Date.parse(ceremony.registrationClosesAt) - 1), FULL_DATE),
    },
  ];
}

type Props = { ceremonies: readonly Ceremony[]; isGraduated: boolean; now: Date };

/** Wisuda for the student: the coming ones, and those they have a seat for. */
export async function Ceremonies({ ceremonies, isGraduated, now }: Props) {
  const t = await getTranslations("graduation.ceremony");
  const shown = ceremonies.filter(({ own, endsAt }) => own !== null || new Date(endsAt) > now);
  // One wisuda each: not another one that is still to come, and no second one after coming to the first.
  const hasSeat = shown.some(({ own, endsAt }) => own !== null && (own.checkedInAt !== null || new Date(endsAt) > now));
  return (
    <div className="flex flex-col gap-8">
      <p className="max-w-[70ch] text-muted-foreground">{t(isGraduated ? "intro" : "introLater")}</p>
      {shown.length === 0 ? <p>{t("none")}</p> : null}
      {shown.map((ceremony) => (
        <CeremonyCard
          key={ceremony.id}
          ceremony={ceremony}
          canRegister={isGraduated && !hasSeat}
          isGraduated={isGraduated}
          now={now}
        />
      ))}
    </div>
  );
}

type CardProps = { ceremony: Ceremony; canRegister: boolean; isGraduated: boolean; now: Date };

async function CeremonyCard({ ceremony, canRegister, isGraduated, now }: CardProps) {
  const t = await getTranslations("graduation.ceremony");
  const format = await getFormatter();
  const { own } = ceremony;
  const state = ceremonyState(ceremony, own, now);
  const facts = await ceremonyFacts(ceremony);
  return (
    <section className="overflow-hidden rounded-md border bg-surface md:flex">
      {own ? (
        // The part of a ticket that someone looks for at the door.
        <div className="flex shrink-0 flex-row items-center justify-between gap-4 border-b border-dashed p-4 md:w-48 md:flex-col md:justify-center md:border-r md:border-b-0 md:p-6 md:text-center">
          <p className="text-muted-foreground">{t("seat")}</p>
          <p className="text-xl font-bold tabular-nums">{format.number(own.number)}</p>
          <p className="text-sm text-muted-foreground">
            {t("seatLine", { size: own.toga, guests: t("guestCount", { count: own.guests }) })}
          </p>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">{t("title")}</h2>
          {own || isGraduated ? <StatusBadge status={`event.${state}`} /> : null}
        </div>
        <dl className="flex flex-col gap-2">
          {facts
            .filter(({ key }) => own === null || (key !== "seats" && key !== "closes"))
            .map(({ key, label, value }) => (
              <div key={key} className="flex flex-col md:flex-row md:gap-4">
                <dt className="text-sm text-muted-foreground md:w-40 md:shrink-0 md:text-base">{label}</dt>
                <dd className="font-medium [overflow-wrap:anywhere] tabular-nums">{value}</dd>
              </div>
            ))}
        </dl>
        {own ? <p className="max-w-[70ch]">{t(`hints.${state as "registered"}`)}</p> : null}
        <div className="flex flex-wrap gap-3 empty:hidden">
          {state === "check_in" ? (
            <Button asChild>
              <Link href={`/student/scan?ceremony=${ceremony.id}`}>
                <ScanLine aria-hidden />
                {t("scan")}
              </Link>
            </Button>
          ) : null}
          {state === "open" && canRegister ? <SeatDialog ceremonyId={ceremony.id} /> : null}
          {own && canChangeSeat(ceremony, own, now) ? (
            <>
              <SeatDialog key={`${own.toga} ${own.guests}`} ceremonyId={ceremony.id} seat={own} />
              <CancelSeatDialog ceremonyId={ceremony.id} />
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
