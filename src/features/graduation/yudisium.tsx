import { Download } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { FactList } from "@/components/fact-list";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { FULL_DATE, GPA } from "@/i18n/formats";
import { graduationChecks, periodState } from "@/lib/academic/graduation";
import { showCertificateCode } from "@/lib/academic/events";

import { RegisterGraduationDialog, TracerDialog, WithdrawGraduationDialog } from "./dialogs";
import { hasAnsweredTracer, type Period, type Progress, type Registration } from "./queries";

type Props = {
  studentId: string;
  progress: Progress;
  registration: Registration | null;
  period: Period | null;
  now: Date;
};

/** The dates of a yudisium period, such as "1 Desember 2026 – 14 Desember 2026". The last day is still open. */
export async function periodDates({ opensAt, closesAt }: Period): Promise<string> {
  const format = await getFormatter();
  const day = (moment: number) => format.dateTime(new Date(moment), FULL_DATE);
  return `${day(Date.parse(opensAt))} – ${day(Date.parse(closesAt) - 1)}`;
}

/** Yudisium for the student: register, wait, and afterwards the result with its papers. */
export async function Yudisium({ studentId, progress, registration, period, now }: Props) {
  if (registration?.status === "approved" && registration.result)
    return <Result studentId={studentId} registration={registration} result={registration.result} />;

  const t = await getTranslations("graduation");
  const format = await getFormatter();
  const state = periodState(period, now);
  const open = graduationChecks(progress.facts).filter(({ isMet }) => !isMet);
  const isWaiting = registration?.status === "submitted";
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">{t("yudisium.title")}</h2>
          {isWaiting ? <StatusBadge status="graduation.submitted" /> : null}
        </div>
        <p className="max-w-[70ch] text-muted-foreground">{t("yudisium.intro")}</p>
        <p className="max-w-[70ch] font-medium">
          {t(`period.${state}`, { dates: period ? await periodDates(period) : "" })}
        </p>
        {registration?.status === "rejected" && registration.note ? (
          <div className="max-w-[70ch] rounded-md border p-4">
            <h3 className="font-medium">{t("yudisium.rejected")}</h3>
            <p className="[overflow-wrap:anywhere] whitespace-pre-line">{registration.note}</p>
          </div>
        ) : null}
        {isWaiting ? (
          <>
            <p className="max-w-[70ch]">
              {t("yudisium.sent", { date: format.dateTime(new Date(registration.sentAt), FULL_DATE) })}
            </p>
            <div>
              <WithdrawGraduationDialog />
            </div>
          </>
        ) : !progress.isReady ? (
          <div className="flex flex-col gap-3">
            <p>{t("yudisium.missing", { count: open.length })}</p>
            <ul className="list-disc pl-5">
              {open.map(({ code }) => (
                <li key={code}>{t(`checks.${code}`)}</li>
              ))}
            </ul>
            <Button asChild variant="outline" className="self-start">
              <Link href="/student/graduation">{t("yudisium.seeProgress")}</Link>
            </Button>
          </div>
        ) : state === "open" && progress.status === "active" ? (
          <div>
            <RegisterGraduationDialog />
          </div>
        ) : null}
      </section>
      <Predicates progress={progress} />
    </div>
  );
}

const PREDICATES = ["satisfactory", "very_satisfactory", "honors"] as const;

/** What each predikat needs, and what the grades would give today. */
async function Predicates({ progress }: { progress: Progress }) {
  const t = await getTranslations("graduation.predicate");
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <dl className="max-w-160 divide-y rounded-md border bg-surface">
        {PREDICATES.map((key) => (
          <div key={key} className="flex flex-col gap-1 px-4 py-3 md:flex-row md:justify-between md:gap-6">
            <dt className="font-medium md:shrink-0">{t(key)}</dt>
            <dd className="text-muted-foreground tabular-nums md:text-right">{t(`rules.${key}`)}</dd>
          </div>
        ))}
      </dl>
      {progress.facts.gpa !== null ? (
        <p className="max-w-[70ch]">
          {progress.predicate ? t("now", { predicate: t(progress.predicate) }) : t("nowNone")}
        </p>
      ) : null}
    </section>
  );
}

const DOCUMENTS = ["letter", "skpi"] as const;

async function Result({
  studentId,
  registration,
  result,
}: {
  studentId: string;
  registration: Registration;
  result: NonNullable<Registration["result"]>;
}) {
  const t = await getTranslations("graduation");
  const format = await getFormatter();
  const hasAnswered = await hasAnsweredTracer();
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">{t("yudisium.passed")}</h2>
          <StatusBadge status="graduation.graduated" />
        </div>
        <FactList
          facts={[
            {
              key: "date",
              label: t("yudisium.date"),
              value: format.dateTime(new Date(registration.decidedAt!), FULL_DATE),
            },
            {
              key: "predicate",
              label: t("predicate.title"),
              value: result.predicate ? t(`predicate.${result.predicate}`) : t("predicate.none"),
            },
            { key: "gpa", label: t("checks.gpa"), value: format.number(result.gpa, GPA) },
            { key: "sks", label: t("checks.sks"), value: format.number(result.passedSks) },
            {
              key: "semesters",
              label: t("yudisium.length"),
              value: t("yudisium.semesters", { count: result.semesters }),
            },
            { key: "code", label: t("yudisium.code"), value: showCertificateCode(result.code) },
          ]}
        />
        <div className="flex flex-wrap gap-3">
          {DOCUMENTS.map((document) => (
            <Button key={document} asChild variant={document === "letter" ? "default" : "outline"}>
              <a href={`/api/graduation/${studentId}/${document}`} download>
                <Download aria-hidden />
                {t(`documents.${document}`)}
              </a>
            </Button>
          ))}
        </div>
        <p className="max-w-[70ch] text-sm text-muted-foreground">{t("documents.hint")}</p>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("tracer.title")}</h2>
        <p className="max-w-[70ch] text-muted-foreground">{t(hasAnswered ? "tracer.thanks" : "tracer.intro")}</p>
        {hasAnswered ? null : (
          <div>
            <TracerDialog />
          </div>
        )}
      </section>
    </div>
  );
}
