import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { ProgressSteps } from "@/components/progress-steps";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { JoinButton } from "@/features/schedule/join-button";
import { FULL_DATE, LONG_DAY, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { atJakarta, jakartaDate, jakartaMinutes } from "@/lib/academic/dates";
import { gradeFor } from "@/lib/academic/grades";
import {
  defenseNeeds,
  defenseScore,
  lecturerTasks,
  MAX_SUPERVISORS,
  needsSchedule,
  nextAction,
  possibleResults,
  THESIS_MIN_MEETINGS,
  thesisSteps,
  type ThesisStep,
} from "@/lib/academic/thesis";

import {
  approveDefense,
  confirmMeeting,
  confirmRevisions,
  passSeminar,
  publishThesisGrade,
  registerDefense,
  repeatSeminar,
  returnMeeting,
  returnTitle,
} from "./actions";
import {
  ApproveTitleDialog,
  DecideDialog,
  FinalFileDialog,
  MeetingDialog,
  ScheduleDialog,
  ScoreDialog,
  TitleForm,
} from "./forms";
import {
  getDefenses,
  getMeetings,
  getThesisLecturers,
  type Defense,
  type LecturerOption,
  type Meeting,
  type Thesis,
} from "./queries";
import { StepDialog } from "./thesis-dialog";

export type Viewer = "student" | "lecturer" | "admin";

const clock = (moment: string) => {
  const minutes = jakartaMinutes(new Date(moment));
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

/** One thesis: what has to happen next, the timeline, the sidang, and the meetings. The same for every role. */
export async function ThesisView({ thesis, viewer }: { thesis: Thesis; viewer: Viewer }) {
  const now = new Date();
  const { status } = thesis.facts;
  const needsLecturers =
    (viewer === "student" && status === "returned") ||
    (viewer === "admin" && status === "defense") ||
    (thesis.duty.isCoordinator && status === "submitted");
  const [t, meetings, defenses, lecturers] = await Promise.all([
    getTranslations("thesis"),
    getMeetings(thesis.id),
    getDefenses(thesis.id),
    needsLecturers ? getThesisLecturers(thesis.id) : [],
  ]);
  const locale = await getLocale();
  const canLog = viewer === "student" && thesis.isRegistered && ["guidance", "defense", "revision"].includes(status);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-8">
        <header className="flex flex-col gap-2">
          <div>
            <StatusBadge status={`thesis.${status}`} />
          </div>
          <h2 className="text-lg font-bold [overflow-wrap:anywhere]">{thesis.title}</h2>
          {viewer === "student" ? null : (
            <p className="text-muted-foreground">
              {t("studentLine", {
                name: thesis.studentName,
                nim: thesis.nim,
                program: localized(thesis.program, locale),
              })}
            </p>
          )}
        </header>
        <Next thesis={thesis} viewer={viewer} defenses={defenses} lecturers={lecturers} now={now} />
        <div className="lg:hidden">
          <Timeline thesis={thesis} />
        </div>
        {thesis.defense ? <Defenses thesis={thesis} defenses={defenses} now={now} /> : null}
        {status === "submitted" || status === "returned" ? null : (
          <Meetings thesis={thesis} meetings={meetings} canLog={canLog} viewer={viewer} now={now} />
        )}
        <section className="flex flex-col gap-2">
          <h3 className="text-lg font-bold">{t("abstract")}</h3>
          <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{thesis.abstract}</p>
        </section>
      </div>
      <aside className="hidden min-w-0 lg:block">
        <Timeline thesis={thesis} />
      </aside>
    </div>
  );
}

type NextProps = {
  thesis: Thesis;
  viewer: Viewer;
  defenses: readonly Defense[];
  lecturers: readonly LecturerOption[];
  now: Date;
};

/** What has to happen next, who does it, and the buttons for whoever is looking. */
async function Next({ thesis, viewer, defenses, lecturers, now }: NextProps) {
  const t = await getTranslations("thesis");
  const format = await getFormatter();
  const { facts, duty, defense } = thesis;
  const action = nextAction(facts, now);
  const who = viewer === "student" ? t("you") : t("theStudent");
  const isWaitingForKrs = !thesis.isRegistered && facts.status !== "finished";
  const needs = action === "meet" ? defenseNeeds(facts) : [];
  const isCoordinating = viewer === "lecturer" && duty.isCoordinator;
  const isStudent = viewer === "student" && thesis.isRegistered;
  const tasks = viewer === "lecturer" ? lecturerTasks(facts, duty, now) : [];
  const latest = defenses.find(({ id }) => id === defense?.id);
  const own = latest?.scores.find(({ lecturerId }) => lecturerId === thesis.myLecturerId)?.score ?? null;
  const scoresOf = (role: string) =>
    (latest?.scores ?? []).filter((row) => row.role === role).map(({ score }) => score);
  const total = tasks.includes("decide") ? defenseScore(scoresOf("supervisor"), scoresOf("examiner")) : null;
  const isScoring =
    viewer === "lecturer" &&
    facts.status === "defense" &&
    latest !== undefined &&
    latest.result === null &&
    new Date(latest.startsAt) <= now &&
    (duty.isSupervisor || latest.scores.some(({ lecturerId }) => lecturerId === thesis.myLecturerId));
  const canPlan = viewer === "admin" && facts.status === "defense";
  const plan =
    canPlan && !needsSchedule(facts) && defense
      ? {
          date: jakartaDate(new Date(defense.startsAt)),
          startTime: clock(defense.startsAt),
          endTime: clock(defense.endsAt),
          room: defense.room,
          meetingUrl: defense.meetingUrl,
          examinerIds: defense.examiners.map(({ id }) => id),
        }
      : undefined;
  const isPlanFixed = plan !== undefined && (latest?.scores.some(({ score }) => score !== null) ?? false);

  return (
    <section className="flex flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
      <div className="flex flex-col gap-2">
        <h3 className="font-bold">{t(facts.status === "finished" ? "done" : "nextStep")}</h3>
        {isWaitingForKrs ? <p className="max-w-[70ch] font-medium">{t("notRegistered", { who })}</p> : null}
        <p className="max-w-[70ch]">
          {t(`next.${action}`, {
            who,
            time: defense ? format.dateTime(new Date(defense.startsAt), { ...LONG_DAY, ...TIME }) : "",
          })}
        </p>
        {needs.length > 0 ? (
          <ul className="list-disc pl-5">
            {needs.map((need) => (
              <li key={need.code}>{need.code === "seminar" ? t("needs.seminar") : t(`needs.${need.code}`, need)}</li>
            ))}
          </ul>
        ) : null}
        {thesis.note ? (
          <p className="max-w-[70ch] [overflow-wrap:anywhere]">
            {t(facts.status === "returned" ? "returnedNote" : "seminarNote", { note: thesis.note })}
          </p>
        ) : null}
        {facts.status === "revision" && defense?.revisionNotes ? (
          <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">
            {t("revisionNote", { note: defense.revisionNotes })}
          </p>
        ) : null}
      </div>

      {isStudent && facts.status === "returned" ? (
        <TitleForm lecturers={lecturers} title={thesis.title} abstract={thesis.abstract} />
      ) : null}
      <div className="flex flex-wrap gap-3 empty:hidden">
        {isStudent && action === "register" ? (
          <StepDialog
            label={t("register.label")}
            title={t("register.label")}
            body={t("register.body")}
            action={registerDefense.bind(null, thesis.id)}
          />
        ) : null}
        {isStudent && facts.status === "final" ? (
          <FinalFileDialog thesisId={thesis.id} hasFile={facts.hasFinalFile} />
        ) : null}
        {facts.hasFinalFile ? (
          <Button asChild variant="outline">
            <a href={`/api/files/thesis/${thesis.id}`} target="_blank" rel="noopener noreferrer">
              {t("finalFile.open")}
            </a>
          </Button>
        ) : null}
        {isCoordinating && facts.status === "submitted" ? (
          <>
            <StepDialog
              label={t("returnTitle.label")}
              title={t("returnTitle.label")}
              variant="outline"
              note={{ label: t("noteForStudent") }}
              action={returnTitle.bind(null, thesis.id)}
            />
            <ApproveTitleDialog thesisId={thesis.id} lecturers={lecturers} preferred={thesis.preferredSupervisor} />
          </>
        ) : null}
        {isCoordinating && facts.status === "guidance" && !facts.isSeminarPassed ? (
          <>
            <StepDialog
              label={t("seminar.repeat")}
              title={t("seminar.repeat")}
              variant="outline"
              note={{ label: t("noteForStudent"), hint: t("seminar.repeatHint") }}
              action={repeatSeminar.bind(null, thesis.id)}
            />
            <StepDialog
              label={t("seminar.pass")}
              title={t("seminar.pass")}
              body={t("seminar.passBody")}
              variant="outline"
              action={passSeminar.bind(null, thesis.id)}
            />
          </>
        ) : null}
        {viewer === "lecturer" && duty.isSupervisor && facts.status === "guidance" && !duty.hasApproved ? (
          <StepDialog
            label={t("approveDefense.label")}
            title={t("approveDefense.label")}
            body={t("approveDefense.body")}
            variant={tasks.includes("approve_defense") ? "default" : "outline"}
            action={approveDefense.bind(null, thesis.id)}
          />
        ) : null}
        {isScoring && latest ? <ScoreDialog defenseId={latest.id} score={own} /> : null}
        {total !== null && latest ? (
          <DecideDialog
            // Below C the choices change, so the dialog starts again.
            key={possibleResults(total)[0]}
            defenseId={latest.id}
            total={format.number(total, { minimumFractionDigits: 2 })}
            results={possibleResults(total)}
          />
        ) : null}
        {tasks.includes("confirm_revisions") ? (
          <StepDialog
            label={t("confirmRevisions.label")}
            title={t("confirmRevisions.label")}
            body={t("confirmRevisions.body")}
            action={confirmRevisions.bind(null, thesis.id)}
          />
        ) : null}
        {tasks.includes("publish") ? (
          <StepDialog
            label={t("publish.label")}
            title={t("publish.label")}
            body={t("publish.body")}
            action={publishThesisGrade.bind(null, thesis.id)}
          />
        ) : null}
        {canPlan && !isPlanFixed ? (
          <ScheduleDialog
            key={plan ? `${plan.date} ${plan.startTime}` : "new"}
            thesisId={thesis.id}
            lecturers={lecturers.filter(({ id }) => !thesis.supervisors.some((row) => row.id === id))}
            supervisors={thesis.supervisors}
            current={plan}
          />
        ) : null}
      </div>
    </section>
  );
}

async function Timeline({ thesis }: { thesis: Thesis }) {
  const t = await getTranslations("thesis");
  const format = await getFormatter();
  const { facts, defense } = thesis;
  const day = (moment: string) => format.dateTime(new Date(moment), FULL_DATE);
  const detail: Partial<Record<ThesisStep, string | null>> = {
    guidance:
      facts.status === "submitted" || facts.status === "returned"
        ? null
        : t(facts.confirmedMeetings < THESIS_MIN_MEETINGS ? "needs.meetings" : "needs.meetingsDone", {
            have: facts.confirmedMeetings,
            need: THESIS_MIN_MEETINGS,
          }),
    seminar: thesis.seminarPassedAt ? day(thesis.seminarPassedAt) : null,
    registration:
      facts.status === "guidance" ? t("needs.approvals", { have: facts.approvals, need: facts.supervisors }) : null,
    defense: defense ? day(defense.startsAt) : null,
    revision: defense?.result === "passed" ? t("noRevisions") : null,
  };
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4">
        <h3 className="text-lg font-bold">{t("progress")}</h3>
        <ProgressSteps
          label={t("progress")}
          steps={thesisSteps(facts).map(({ step, state }) => ({
            key: step,
            label: t(`steps.${step}`),
            state,
            detail: detail[step],
          }))}
        />
      </section>
      <dl className="flex flex-col gap-3">
        <div>
          <dt className="text-sm text-muted-foreground">
            {t(thesis.supervisors.length > 0 ? "supervisors" : "preferred", { max: MAX_SUPERVISORS })}
          </dt>
          {thesis.supervisors.length > 0 ? (
            thesis.supervisors.map(({ id, name }) => (
              <dd key={id} className="font-medium">
                {name}
              </dd>
            ))
          ) : (
            <dd className="font-medium">{thesis.preferredSupervisor}</dd>
          )}
        </div>
        {thesis.semesters > 1 ? (
          <div>
            <dt className="text-sm text-muted-foreground">{t("duration")}</dt>
            <dd className="font-medium">{t("semesters", { count: thesis.semesters })}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

/** The latest sidang with its place and panel, and the result of every one so far. */
async function Defenses({ thesis, defenses, now }: { thesis: Thesis; defenses: readonly Defense[]; now: Date }) {
  const t = await getTranslations("thesis");
  const format = await getFormatter();
  const plan = thesis.defense!;
  const isOpen = plan.result === null;
  const isLive = isOpen && new Date(plan.startsAt) <= now && new Date(plan.endsAt) > now;
  const isToday = isOpen && jakartaDate(new Date(plan.startsAt)) === jakartaDate(now);
  const number = (value: number) => format.number(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-lg font-bold">{t("defense.title")}</h3>
      {isOpen ? (
        <div className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-bold tabular-nums">
              {t(isToday ? "defense.today" : "defense.when", {
                day: format.dateTime(new Date(plan.startsAt), LONG_DAY),
                from: format.dateTime(new Date(plan.startsAt), TIME),
                to: format.dateTime(new Date(plan.endsAt), TIME),
              })}
            </p>
            {isLive ? <StatusBadge status="session.live" /> : null}
          </div>
          <p>{plan.room ?? t("defense.online")}</p>
          <p className="text-muted-foreground">
            {t("defense.examiners", { names: format.list(plan.examiners.map(({ name }) => name)) })}
          </p>
          <div className="empty:hidden">
            <JoinButton
              entry={{ ...plan, mode: plan.meetingUrl ? "online" : "onsite", isCancelled: false }}
              now={now}
            />
          </div>
        </div>
      ) : null}
      {defenses.map((defense) => {
        const scoresOf = (role: string) => defense.scores.filter((row) => row.role === role).map(({ score }) => score);
        const total = defenseScore(scoresOf("supervisor"), scoresOf("examiner"));
        const hasScores = defense.scores.some(({ score }) => score !== null);
        if (defense.result === null && !hasScores) return null;
        const title = t("defense.attempt", { number: defense.attempt });
        return (
          <div key={defense.id} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h4 className="font-bold">{title}</h4>
              <span className="text-sm text-muted-foreground">
                {format.dateTime(new Date(defense.startsAt), FULL_DATE)}
              </span>
              {defense.result ? <StatusBadge status={`defense.${defense.result}`} /> : null}
            </div>
            {hasScores ? (
              <DataTable
                label={title}
                rows={defense.scores}
                rowKey={({ lecturerId }) => lecturerId}
                columns={[
                  { key: "name", label: t("defense.lecturer"), isTitle: true, cell: (row) => row.name },
                  { key: "role", label: t("defense.role"), cell: (row) => t(`defense.roles.${row.role}`) },
                  {
                    key: "score",
                    label: t("defense.score"),
                    isNumber: true,
                    cell: (row) => (row.score === null ? t("defense.noScore") : number(row.score)),
                  },
                ]}
              />
            ) : (
              <p className="text-muted-foreground">{t("defense.scoresLater")}</p>
            )}
            {total !== null ? (
              <p className="font-medium">
                {t("defense.total", { score: number(total), letter: gradeFor(total).letter })}
              </p>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

type MeetingsProps = {
  thesis: Thesis;
  meetings: readonly Meeting[];
  canLog: boolean;
  viewer: Viewer;
  now: Date;
};

async function Meetings({ thesis, meetings, canLog, viewer, now }: MeetingsProps) {
  const t = await getTranslations("thesis");
  const format = await getFormatter();
  const today = jakartaDate(now);
  const nameOf = (id: string) => thesis.supervisors.find((row) => row.id === id)?.name ?? "";
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold">{t("meetings.title")}</h3>
        {canLog ? <MeetingDialog thesisId={thesis.id} supervisors={thesis.supervisors} today={today} /> : null}
      </div>
      {meetings.length === 0 ? (
        <p className="text-muted-foreground">{t(viewer === "student" ? "meetings.emptyOwn" : "meetings.empty")}</p>
      ) : (
        <ul className="divide-y rounded-md border bg-surface">
          {meetings.map((meeting) => {
            const date = format.dateTime(atJakarta(meeting.metOn, "12:00"), FULL_DATE);
            const isMine =
              viewer === "lecturer" && meeting.status === "pending" && meeting.supervisorId === thesis.myLecturerId;
            return (
              <li key={meeting.id} className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="font-medium tabular-nums">{date}</h4>
                    <p className="text-sm text-muted-foreground">{nameOf(meeting.supervisorId)}</p>
                  </div>
                  <StatusBadge status={`guidance.${meeting.status}`} />
                </div>
                <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{meeting.notes}</p>
                {meeting.feedback ? (
                  <p className="max-w-[70ch] text-sm [overflow-wrap:anywhere] text-muted-foreground">
                    {t("meetings.feedback", { note: meeting.feedback })}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2 empty:hidden">
                  {meeting.hasFile ? (
                    <Button asChild variant="outline">
                      <a
                        href={`/api/files/guidance/${meeting.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t("meetings.openDraftOf", { date })}
                      >
                        {t("meetings.openDraft")}
                      </a>
                    </Button>
                  ) : null}
                  {canLog && meeting.status !== "confirmed" ? (
                    <MeetingDialog
                      thesisId={thesis.id}
                      supervisors={thesis.supervisors}
                      today={today}
                      meeting={meeting}
                      meetingName={t("meetings.changeOne", { date })}
                    />
                  ) : null}
                  {isMine ? (
                    <>
                      <StepDialog
                        label={t("meetings.return")}
                        title={t("meetings.return")}
                        name={t("meetings.returnOne", { date })}
                        variant="outline"
                        note={{ label: t("noteForStudent") }}
                        action={returnMeeting.bind(null, meeting.id)}
                      />
                      <StepDialog
                        label={t("meetings.confirm")}
                        title={t("meetings.confirm")}
                        name={t("meetings.confirmOne", { date })}
                        note={{ label: t("noteForStudent"), hint: t("optional") }}
                        action={confirmMeeting.bind(null, meeting.id)}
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
