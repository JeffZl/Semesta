import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { ShareBar } from "@/features/analytics/bars";
import { FULL_DATE, GPA, TIME } from "@/i18n/formats";
import { jakartaDate } from "@/lib/academic/dates";
import {
  CLEARANCE_CHECKS,
  GRADUATION_POINTS,
  GRADUATION_SKS,
  graduationChecks,
  MIN_TRACER_RESPONSES,
  OCCUPATIONS,
  periodState,
  WAITING_TIMES,
} from "@/lib/academic/graduation";

import { CeremonyDialog, PeriodDialog } from "./dialogs";
import { graduationStatus } from "./progress";
import { getCandidates, getCeremonies, getPeriod, getTracerResults } from "./queries";
import { periodDates } from "./yudisium";

/** The yudisium period, and every student with a thesis. Who waits for a decision comes first. */
export async function CandidateList() {
  const t = await getTranslations("graduation");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();
  const [candidates, period] = await Promise.all([getCandidates(), getPeriod()]);
  const waiting = candidates.filter(({ registration }) => registration === "submitted").length;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h2 className="font-bold">{t("period.title")}</h2>
          <p>{t(`period.${periodState(period, new Date())}`, { dates: period ? await periodDates(period) : "" })}</p>
        </div>
        <div>
          <PeriodDialog
            key={JSON.stringify(period)}
            period={
              period && {
                opensOn: jakartaDate(new Date(period.opensAt)),
                closesOn: jakartaDate(new Date(Date.parse(period.closesAt) - 1)),
              }
            }
          />
        </div>
      </section>
      <p className="max-w-[70ch]">{t("waiting", { count: waiting })}</p>
      {candidates.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <DataTable
          label={nav("graduation.label")}
          rows={candidates}
          rowKey={({ id }) => id}
          columns={[
            {
              key: "student",
              label: t("columns.student"),
              isTitle: true,
              cell: ({ id, name }) => (
                <Link href={`/admin/users/${id}`} className="inline-flex min-h-11 items-center hover:underline">
                  <Person name={name} />
                </Link>
              ),
            },
            { key: "nim", label: t("columns.nim"), isDetail: true, needsWidth: true, cell: ({ nim }) => nim },
            {
              key: "sks",
              label: t("columns.sks"),
              isNumber: true,
              isExtra: true,
              needsWidth: true,
              cell: ({ facts }) => t("of", { have: facts.passedSks, need: GRADUATION_SKS }),
            },
            {
              key: "gpa",
              label: t("columns.gpa"),
              isNumber: true,
              isExtra: true,
              needsWidth: true,
              cell: ({ facts }) => (facts.gpa === null ? "-" : format.number(facts.gpa, GPA)),
            },
            {
              key: "points",
              label: t("columns.points"),
              isNumber: true,
              isExtra: true,
              cell: ({ facts }) => t("of", { have: facts.points, need: GRADUATION_POINTS }),
            },
            {
              key: "clear",
              label: t("columns.clear"),
              isNumber: true,
              cell: ({ facts }) =>
                t("of", {
                  have: graduationChecks(facts).filter(
                    ({ code, isMet }) => isMet && CLEARANCE_CHECKS.some((clear) => clear === code),
                  ).length,
                  need: CLEARANCE_CHECKS.length,
                }),
            },
            {
              key: "status",
              label: t("columns.status"),
              cell: (row) => <StatusBadge status={graduationStatus(row)} />,
            },
            {
              key: "action",
              label: t("columns.action"),
              isAction: true,
              cell: ({ id, name, registration }) => {
                const isWaiting = registration === "submitted";
                return (
                  <Button asChild variant={isWaiting ? "default" : "outline"}>
                    <Link href={`/admin/graduation/${id}`} aria-label={t(isWaiting ? "checkOne" : "openOne", { name })}>
                      {t(isWaiting ? "check" : "see")}
                    </Link>
                  </Button>
                );
              },
            },
          ]}
        />
      )}
    </div>
  );
}

export async function CeremonyList() {
  const t = await getTranslations("graduation.ceremony");
  const format = await getFormatter();
  const ceremonies = await getCeremonies(null);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <CeremonyDialog />
      </div>
      {ceremonies.length === 0 ? (
        <p className="max-w-[70ch] text-muted-foreground">{t("emptyAdmin")}</p>
      ) : (
        <DataTable
          label={t("title")}
          rows={ceremonies.toReversed()}
          rowKey={({ id }) => id}
          columns={[
            {
              key: "date",
              label: t("date"),
              isTitle: true,
              cell: ({ id, startsAt }) => (
                <Link
                  href={`/admin/graduation/ceremonies/${id}`}
                  className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                >
                  {format.dateTime(new Date(startsAt), { ...FULL_DATE, ...TIME })}
                </Link>
              ),
            },
            { key: "location", label: t("location"), cell: ({ location }) => location },
            {
              key: "seats",
              label: t("seats"),
              isNumber: true,
              cell: ({ taken, quota }) => t("seatsTaken", { taken, quota }),
            },
          ]}
        />
      )}
    </div>
  );
}

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

/** Tracer study: totals only, once enough graduates have answered. */
export async function TracerTotals() {
  const t = await getTranslations("graduation.tracer");
  const format = await getFormatter();
  const { graduates, responses, answers } = await getTracerResults();
  if (!answers)
    return (
      <div className="flex flex-col gap-3">
        <p>{t("answered", { responses, graduates })}</p>
        <p className="max-w-[70ch] text-muted-foreground">{t("tooFew", { minimum: MIN_TRACER_RESPONSES })}</p>
      </div>
    );
  const working = WAITING_TIMES.reduce((sum, key) => sum + answers.waits[key], 0);
  const groups = [
    {
      title: t("occupation"),
      rows: OCCUPATIONS.map((key) => ({
        key,
        label: t(`occupations.${key}`),
        share: answers.occupations[key] / responses,
        value: t("people", { count: answers.occupations[key] }),
      })),
    },
    {
      title: t("waiting"),
      rows: WAITING_TIMES.map((key) => ({
        key,
        label: t(`waits.${key}`),
        share: working === 0 ? 0 : answers.waits[key] / working,
        value: t("people", { count: answers.waits[key] }),
      })),
    },
    {
      title: t("averages"),
      rows: [
        ...(answers.relevance === null ? [] : [{ key: "relevance" as const, average: answers.relevance }]),
        { key: "preparation" as const, average: answers.preparation },
      ].map(({ key, average }) => ({
        key,
        label: t(key),
        share: average / 5,
        value: format.number(average, ONE_DECIMAL),
      })),
    },
  ];
  return (
    <div className="flex max-w-220 flex-col gap-8">
      <p>{t("answered", { responses, graduates })}</p>
      {groups.map(({ title, rows }) => (
        <section key={title} className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <dl className="divide-y rounded-md border bg-surface">
            {rows.map(({ key, label, share, value }) => (
              <div
                key={key}
                className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between md:gap-6"
              >
                <dt>{label}</dt>
                <dd className="flex shrink-0 items-center gap-4">
                  <ShareBar share={share} />
                  <span className="w-20 text-right font-bold tabular-nums">{value}</span>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
