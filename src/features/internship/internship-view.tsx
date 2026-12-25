import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { ProgressSteps } from "@/components/progress-steps";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { FULL_DATE } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { atJakarta, jakartaDate } from "@/lib/academic/dates";
import { gradeFor, isPassed } from "@/lib/academic/grades";
import {
  FIELD_WEIGHT,
  internshipScore,
  internshipSteps,
  LOGBOOK_MIN_ENTRIES,
  nextInternshipAction,
  SUPERVISOR_WEIGHT,
} from "@/lib/academic/internship";

import { returnEntry, returnPlace, returnReport } from "./actions";
import { ApproveDialog, ConfirmEntriesDialog, EntryDialog, GradeDialog, PlaceForm, ReportDialog } from "./dialogs";
import { NoteDialog } from "./internship-dialog";
import { getCourseLecturers, getLogbook, type Internship, type LogbookEntry } from "./queries";

export type Viewer = "student" | "lecturer" | "admin";
type Props = { internship: Internship; viewer: Viewer };

/** One internship: what has to happen next, the steps, the place, and the logbook. The same for every role. */
export async function InternshipView({ internship, viewer }: Props) {
  const { status } = internship.facts;
  const t = await getTranslations("internship");
  const locale = await getLocale();
  const hasLogbook = status !== "submitted" && status !== "returned";
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-8">
        <header className="flex flex-col gap-2">
          <div>
            <StatusBadge status={`internship.${status}`} />
          </div>
          <h2 className="text-lg font-bold [overflow-wrap:anywhere]">{internship.place}</h2>
          {viewer === "student" ? null : (
            <p className="text-muted-foreground">
              {t("studentLine", {
                course: localized(internship.course, locale),
                nim: internship.nim,
                program: localized(internship.program, locale),
              })}
            </p>
          )}
        </header>
        <Next internship={internship} viewer={viewer} />
        <div className="lg:hidden">
          <Progress internship={internship} />
        </div>
        {internship.scores ? <Scores internship={internship} /> : null}
        <Details internship={internship} />
        {hasLogbook ? <Logbook internship={internship} viewer={viewer} /> : null}
      </div>
      <aside className="hidden min-w-0 lg:block">
        <Progress internship={internship} />
      </aside>
    </div>
  );
}

/** What has to happen next, who does it, and the buttons for whoever is looking. */
async function Next({ internship, viewer }: Props) {
  const t = await getTranslations("internship");
  const { id, facts, duty, note } = internship;
  const action = nextInternshipAction(facts);
  const who = viewer === "student" ? t("you") : t("theStudent");
  const isReviewing = viewer === "lecturer" && duty.isCoordinator && facts.status === "submitted";
  const isGrading = viewer === "lecturer" && duty.isSupervisor && facts.status === "report";
  const lecturers = isReviewing ? await getCourseLecturers(internship.courseId) : [];
  const canUpload = viewer === "student" && (action === "upload_report" || action === "wait_grade");
  const hasFailed =
    internship.scores !== null &&
    !isPassed(gradeFor(internshipScore(internship.scores.field, internship.scores.supervisor)).points);

  return (
    <section className="flex flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
      <div className="flex flex-col gap-2">
        <h3 className="font-bold">{t(facts.status === "finished" ? "done" : "nextStep")}</h3>
        <p className="max-w-[70ch]">
          {t(`next.${hasFailed ? "failed" : action}`, {
            who,
            have: facts.confirmedEntries,
            need: LOGBOOK_MIN_ENTRIES,
          })}
        </p>
        {note ? (
          <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">
            {t(facts.status === "returned" ? "placeNote" : "reportNote", { note })}
          </p>
        ) : null}
      </div>
      {viewer === "student" && facts.status === "returned" ? (
        <PlaceForm enrollmentId={internship.enrollmentId} current={internship} />
      ) : null}
      <div className="flex flex-wrap gap-3 empty:hidden">
        {internship.hasReport ? (
          <Button asChild variant="outline">
            <a href={`/api/files/internship/${id}`} target="_blank" rel="noopener noreferrer">
              {t("report.open")}
            </a>
          </Button>
        ) : null}
        {canUpload ? <ReportDialog internshipId={id} hasReport={internship.hasReport} /> : null}
        {isReviewing ? (
          <>
            <NoteDialog label={t("returnPlace")} variant="outline" action={returnPlace.bind(null, id)} />
            <ApproveDialog internshipId={id} lecturers={lecturers} />
          </>
        ) : null}
        {isGrading ? (
          <>
            <NoteDialog
              label={t("returnReport")}
              variant="outline"
              hint={t("returnReportHint")}
              action={returnReport.bind(null, id)}
            />
            <GradeDialog internshipId={id} mentor={internship.mentor} />
          </>
        ) : null}
        {viewer === "student" && hasFailed ? (
          <Button asChild>
            <Link href="/student/krs">{t("start.openKrs")}</Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}

async function Progress({ internship }: { internship: Internship }) {
  const t = await getTranslations("internship");
  const { facts } = internship;
  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-lg font-bold">{t("progress")}</h3>
      <ProgressSteps
        label={t("progress")}
        steps={internshipSteps(facts).map(({ step, state }) => ({
          key: step,
          label: t(`steps.${step}`),
          state,
          detail:
            step === "logbook" && state !== "upcoming"
              ? t("logbook.count", { have: facts.confirmedEntries, need: LOGBOOK_MIN_ENTRIES })
              : null,
        }))}
      />
    </section>
  );
}

async function Scores({ internship }: { internship: Internship }) {
  const t = await getTranslations("internship");
  const format = await getFormatter();
  const scores = internship.scores!;
  const total = internshipScore(scores.field, scores.supervisor);
  const rows = [
    { key: "field", label: t("scores.field", { percent: FIELD_WEIGHT }), value: format.number(scores.field) },
    {
      key: "supervisor",
      label: t("scores.supervisor", { percent: SUPERVISOR_WEIGHT }),
      value: format.number(scores.supervisor),
    },
    {
      key: "final",
      label: t("grade.final"),
      value: t("grade.result", { letter: gradeFor(total).letter, score: format.number(total) }),
    },
  ];
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-lg font-bold">{t("scores.title")}</h3>
      <dl className="max-w-120 divide-y rounded-md border bg-surface">
        {rows.map(({ key, label, value }) => (
          <div key={key} className="flex justify-between gap-4 px-4 py-3 last:font-bold">
            <dt>{label}</dt>
            <dd className="shrink-0 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

async function Details({ internship }: { internship: Internship }) {
  const t = await getTranslations("internship.details");
  const format = await getFormatter();
  const day = (date: string) => atJakarta(date, "12:00");
  const facts = [
    ["location", internship.location],
    ["dates", format.dateTimeRange(day(internship.startsOn), day(internship.endsOn), FULL_DATE)],
    ["mentor", internship.mentor],
    ["supervisor", internship.supervisor ?? t("noSupervisor")],
  ] as const;
  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-lg font-bold">{t("title")}</h3>
      <dl className="grid gap-4 md:grid-cols-2">
        {facts.map(([key, value]) => (
          <div key={key} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{t(key)}</dt>
            <dd className="font-medium [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
        <div className="min-w-0 md:col-span-2">
          <dt className="text-sm text-muted-foreground">{t("plan")}</dt>
          <dd className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{internship.plan}</dd>
        </div>
      </dl>
    </section>
  );
}

async function Logbook({ internship, viewer }: Props) {
  const t = await getTranslations("internship.logbook");
  const format = await getFormatter();
  const entries = await getLogbook(internship.id);
  const { id, startsOn, endsOn, facts, duty } = internship;
  const isRunning = facts.status === "active" || facts.status === "report";
  const today = jakartaDate(new Date());
  const until = today < endsOn ? today : endsOn;
  const hasStarted = startsOn <= today;
  const canWrite = viewer === "student" && isRunning && hasStarted;
  const canReview = viewer === "lecturer" && isRunning && duty.isSupervisor;
  const waiting = entries.filter(({ status }) => status === "pending").map((entry) => entry.id);
  const dateOf = ({ workedOn }: LogbookEntry) => format.dateTime(atJakarta(workedOn, "12:00"), FULL_DATE);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold">{t("title")}</h3>
        {canWrite ? <EntryDialog internshipId={id} from={startsOn} until={until} /> : null}
        {canReview && waiting.length > 1 ? (
          <ConfirmEntriesDialog
            internshipId={id}
            entryIds={waiting}
            label={t("confirmAll", { count: waiting.length })}
            body={t("confirmAllBody")}
          />
        ) : null}
      </div>
      {entries.length === 0 ? (
        <p className="text-muted-foreground">
          {viewer === "student"
            ? hasStarted
              ? t("emptyOwn")
              : t("notStarted", { date: format.dateTime(atJakarta(startsOn, "12:00"), FULL_DATE) })
            : t("empty")}
        </p>
      ) : (
        <ul className="divide-y rounded-md border bg-surface">
          {entries.map((entry) => {
            const date = dateOf(entry);
            return (
              <li key={entry.id} className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h4 className="font-medium tabular-nums">{date}</h4>
                  <StatusBadge status={`guidance.${entry.status}`} />
                </div>
                <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{entry.activity}</p>
                {entry.feedback ? (
                  <p className="max-w-[70ch] text-sm [overflow-wrap:anywhere] text-muted-foreground">
                    {t("feedback", { note: entry.feedback })}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2 empty:hidden">
                  {canWrite && entry.status !== "confirmed" ? (
                    <EntryDialog
                      internshipId={id}
                      from={startsOn}
                      until={until}
                      entry={entry}
                      entryName={t("changeOne", { date })}
                    />
                  ) : null}
                  {canReview && entry.status === "pending" ? (
                    <>
                      <NoteDialog
                        label={t("return")}
                        name={t("returnOne", { date })}
                        variant="outline"
                        action={returnEntry.bind(null, id, entry.id)}
                      />
                      <ConfirmEntriesDialog
                        internshipId={id}
                        entryIds={[entry.id]}
                        label={t("confirm")}
                        name={t("confirmOne", { date })}
                      />
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
