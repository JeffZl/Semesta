import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { LONG_DAY, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { getInternships } from "@/features/internship/queries";
import { APPEAL_DAYS } from "@/lib/academic/appeals";

import { AppealDialog, RequestDialog } from "./dialogs";
import { REQUEST_KINDS } from "./kinds";
import { AppealList, RequestList } from "./lists";
import { countWaitingServices, getAppealable, getAppeals, getRequestOptions, getRequests, waitsFor } from "./queries";

/** Layanan Surat for students: each service with what it is for, and how earlier requests went. */
export async function StudentServicesPage() {
  const t = await getTranslations("services");
  const nav = await getTranslations("nav.items");
  const errors = await getTranslations("errors.services");
  const learning = await getTranslations("learning");
  const format = await getFormatter();
  const locale = await getLocale();
  const [requests, options, appeals, appealable, internships] = await Promise.all([
    getRequests(),
    getRequestOptions(),
    getAppeals(),
    getAppealable(),
    getInternships(),
  ]);
  // A place that the student proposed is where the letter most likely goes.
  const proposed = internships.find(({ facts }) => facts.status !== "finished");
  return (
    <div className="flex max-w-220 flex-col gap-10">
      <h1 className="text-xl font-bold">{nav("services.label")}</h1>
      {REQUEST_KINDS.map((kind) => {
        const own = requests.filter((request) => request.kind === kind);
        const block = options[kind];
        return (
          <section key={kind} className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t(`${kind}.name`)}</h2>
            <p className="max-w-[70ch] text-muted-foreground">{t(`${kind}.intro`)}</p>
            {block ? (
              <p className="max-w-[70ch]">{errors(block)}</p>
            ) : (
              <div>
                <RequestDialog
                  kind={kind}
                  address={
                    kind === "internship_letter" && proposed
                      ? { recipient: proposed.place, city: proposed.location }
                      : undefined
                  }
                />
              </div>
            )}
            {own.length > 0 ? <RequestList role="student" requests={own} /> : null}
          </section>
        );
      })}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("appeal.name")}</h2>
        <p className="max-w-[70ch] text-muted-foreground">{t("appeal.intro", { days: APPEAL_DAYS })}</p>
        {appealable.length > 0 ? (
          <ul className="divide-y rounded-md border bg-surface">
            {appealable.map(({ classId, course, section, letter, closesAt }) => (
              <li key={classId} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <h3 className="font-medium">{learning("classLine", { code: localized(course, locale), section })}</h3>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {t("appeal.open", {
                      letter,
                      time: format.dateTime(new Date(closesAt), { ...LONG_DAY, ...TIME }),
                    })}
                  </p>
                </div>
                <div>
                  <AppealDialog classId={classId} course={localized(course, locale)} letter={letter} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t("appeal.none")}</p>
        )}
        {appeals.length > 0 ? <AppealList role="student" appeals={appeals} /> : null}
      </section>
    </div>
  );
}

const DECIDED_SHOWN = 20;

/** Layanan Surat for whoever decides: what waits for them first, then what is on its way or done. */
export async function ReviewServicesPage({ role }: { role: "lecturer" | "admin" }) {
  const t = await getTranslations("services");
  const nav = await getTranslations("nav.items");
  const [requests, appeals] = await Promise.all([getRequests(), getAppeals()]);
  const isTurn = ({ status }: { status: Parameters<typeof waitsFor>[1] }) => waitsFor(role, status);
  const waiting = { requests: requests.filter(isTurn), appeals: appeals.filter(isTurn) };
  const others = {
    requests: requests.filter((row) => !isTurn(row)).slice(0, DECIDED_SHOWN),
    appeals: appeals.filter((row) => !isTurn(row)).slice(0, DECIDED_SHOWN),
  };
  const parts = [
    { key: "waiting", ...waiting, empty: t("review.nothing") },
    { key: "others", ...others, empty: t("review.nothingElse") },
  ] as const;
  return (
    <div className="flex max-w-220 flex-col gap-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-bold">{nav("services.label")}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t(`review.${role}`)}</p>
      </div>
      {parts.map((part) => (
        <section key={part.key} className="flex flex-col gap-4">
          <h2 className="text-lg font-bold">{t(`review.${part.key}`)}</h2>
          {part.requests.length + part.appeals.length === 0 ? (
            <p className="text-muted-foreground">{part.empty}</p>
          ) : null}
          {/* The oldest first where someone waits. */}
          {part.requests.length > 0 ? (
            <RequestList role={role} requests={part.key === "waiting" ? part.requests.toReversed() : part.requests} />
          ) : null}
          {part.appeals.length > 0 ? (
            <AppealList role={role} appeals={part.key === "waiting" ? part.appeals.toReversed() : part.appeals} />
          ) : null}
        </section>
      ))}
    </div>
  );
}

/** On the home pages: how many requests wait for this person. Often nothing. */
export async function ServicesCallout({ role }: { role: "lecturer" | "admin" }) {
  const count = await countWaitingServices(role);
  if (count === 0) return null;
  const t = await getTranslations("services.review");
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p>{t("home", { count })}</p>
      <Button asChild className="self-start md:self-auto">
        <Link href={`/${role}/services`}>{t("open")}</Link>
      </Button>
    </section>
  );
}

/** Below a student's own final grade, for as long as it can be appealed. */
export async function AppealNote({ classId }: { classId: string }) {
  const found = (await getAppealable()).find((item) => item.classId === classId);
  if (!found) return null;
  const t = await getTranslations("services.appeal");
  const format = await getFormatter();
  return (
    <div className="flex flex-col items-start gap-3 border-t pt-4">
      <p className="max-w-[70ch]">
        {t("note", { time: format.dateTime(new Date(found.closesAt), { ...LONG_DAY, ...TIME }) })}
      </p>
      <Button asChild variant="outline">
        <Link href="/student/services">{t("ask")}</Link>
      </Button>
    </div>
  );
}
