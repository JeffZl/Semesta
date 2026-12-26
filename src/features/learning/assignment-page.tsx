import { Paperclip } from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { GroupBoard } from "@/features/groups/group-board";
import { OwnGroup } from "@/features/groups/own-group";
import { RubricSection } from "@/features/rubrics/rubric-section";
import { getGroups } from "@/features/groups/queries";
import { LONG_DAY, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { canSubmit, isLate, isPastDue, submissionState } from "@/lib/academic/assignments";
import { jakartaDate } from "@/lib/academic/dates";

import { deleteAssignment } from "./actions";
import { AssignmentDialog } from "./assignment-dialog";
import { BackLink, classPath, type ClassRole } from "./class-frame";
import { ConfirmButton } from "./confirm-button";
import { canGrade, DraftNote } from "./draft-note";
import { DueLine } from "./due-line";
import { GradeDialog } from "./grade-dialog";
import { PublishScores } from "./publish-scores";
import { countWaiting, getAssignment, getClass, getClassPeople, timingOf, type Assignment } from "./queries";
import { sessionOptions } from "./session-options";
import { SubmitForm } from "./submit-form";

type Props = { role: ClassRole; profileId: string; classId: string; assignmentId: string };

export async function AssignmentPage({ role, profileId, classId, assignmentId }: Props) {
  const [found, assignment] = await Promise.all([
    getClass(classId, role, profileId),
    getAssignment(assignmentId, classId),
  ]);
  if (!found || !assignment) notFound();
  const t = await getTranslations("learning");
  const locale = await getLocale();
  const listPath = `${classPath(role, classId)}?tab=assignments`;
  const { groupRules } = assignment;
  const { submissions, placed, ...details } = assignment;
  const needsGroup = groupRules !== null && placed.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={listPath}>{t("backToClass")}</BackLink>
      <div>
        <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{assignment.title}</h1>
        <p className="text-muted-foreground">
          {t("classLine", { code: localized(found.name, locale), section: found.section })}
        </p>
        <DueLine dueAt={assignment.dueAt} />
        <p className="text-sm text-muted-foreground">
          {t(assignment.allowLate ? "assignments.late" : "assignments.notLate")}
        </p>
      </div>
      {assignment.instructions ? (
        <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{assignment.instructions}</p>
      ) : null}
      {assignment.hasAttachment || role === "lecturer" ? (
        <div className="flex flex-wrap gap-3">
          {assignment.hasAttachment ? (
            <Button asChild variant="outline">
              <a href={`/api/files/attachment/${assignment.id}`} target="_blank" rel="noopener noreferrer">
                <Paperclip aria-hidden />
                {t("assignments.openAttachment")}
              </a>
            </Button>
          ) : null}
          {role === "lecturer" ? (
            <AssignmentDialog
              classId={classId}
              sessions={await sessionOptions(found.sessions)}
              defaultDueDate=""
              assignment={details}
            />
          ) : null}
          {role === "lecturer" && submissions.length === 0 ? (
            <ConfirmButton
              label={t("assignments.delete")}
              title={t("assignments.deleteTitle")}
              body={t("assignments.deleteBody")}
              confirm={t("assignments.delete")}
              action={deleteAssignment.bind(null, assignment.id)}
              doneHref={listPath}
            />
          ) : null}
        </div>
      ) : null}
      <RubricSection role={role} assignment={assignment} />
      {role === "student" ? (
        <>
          {groupRules ? <OwnGroup assignment={assignment} rules={groupRules} /> : null}
          {needsGroup ? null : <OwnSubmission assignment={assignment} />}
        </>
      ) : groupRules ? (
        <GroupBoard role={role} assignment={assignment} rules={groupRules} />
      ) : (
        <Submissions assignment={assignment} role={role} />
      )}
    </div>
  );
}

async function OwnSubmission({ assignment }: { assignment: Assignment }) {
  const t = await getTranslations("learning.submission");
  const grading = await getTranslations("learning.grading");
  const format = await getFormatter();
  const now = new Date();
  const timing = timingOf(assignment);
  const own = assignment.submissions[0];
  const groups = await getTranslations("groups");
  const group = assignment.groupRules ? (await getGroups(assignment.id)).find(({ isMine }) => isMine) : undefined;
  const isOpen = canSubmit(timing, now);
  const state = submissionState(timing, now, (moment) => jakartaDate(new Date(moment)) === jakartaDate(now));

  return (
    <section className="flex max-w-160 flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t("title")}</h2>
        <StatusBadge status={`assignment.${state}`} />
      </div>
      {state === "scored" && own ? (
        <dl className="flex flex-col gap-3">
          <div>
            <dt className="text-sm text-muted-foreground">{t("score")}</dt>
            <dd className="text-lg font-bold tabular-nums">{t("outOf", { score: format.number(own.score ?? 0) })}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{t("feedback")}</dt>
            <dd className="[overflow-wrap:anywhere] whitespace-pre-line">{own.feedback || t("noFeedback")}</dd>
          </div>
        </dl>
      ) : null}
      {own ? (
        <div className="flex flex-col gap-3">
          <p className="tabular-nums">
            {group
              ? groups("submittedBy", {
                  name: group.submittedBy ?? "",
                  time: format.dateTime(new Date(own.submittedAt), { ...LONG_DAY, ...TIME }),
                })
              : t("on", { time: format.dateTime(new Date(own.submittedAt), { ...LONG_DAY, ...TIME }) })}
          </p>
          <Button asChild variant="outline" className="self-start">
            <a href={`/api/files/submission/${own.id}`} target="_blank" rel="noopener noreferrer">
              {group ? grading("open") : t("open")}
            </a>
          </Button>
          {assignment.scoresPublishedAt ? (
            own.score === null ? (
              <p className="text-muted-foreground">{t("noScore")}</p>
            ) : null
          ) : (
            <p className="text-muted-foreground">{t("waiting")}</p>
          )}
        </div>
      ) : (
        <p>{group ? groups("notSubmitted") : t("none")}</p>
      )}
      {isOpen ? (
        <div className="flex flex-col gap-3 border-t pt-4">
          <p className="text-sm text-muted-foreground">
            {group ? <>{groups("forAll")} </> : null}
            {t(isPastDue(assignment.dueAt, now) ? "lateHint" : "replaceHint")}
          </p>
          <SubmitForm assignmentId={assignment.id} isReplacing={Boolean(own)} />
        </div>
      ) : own ? null : (
        <p className="text-muted-foreground">{t("closed")}</p>
      )}
    </section>
  );
}

async function Submissions({ assignment, role }: { assignment: Assignment; role: Exclude<ClassRole, "student"> }) {
  const t = await getTranslations("learning.grading");
  const list = await getTranslations("learning.assignments");
  const format = await getFormatter();
  const people = await getClassPeople(assignment.classId);
  const moment = (value: string) => format.dateTime(new Date(value), { day: "numeric", month: "short", ...TIME });

  // Work that waits for a score comes first, then graded work, then those who handed in nothing.
  const order = (row: { own: Assignment["submissions"][number] | undefined }) =>
    !row.own ? 2 : row.own.score === null ? 0 : 1;
  const rows = people
    .map((person) => ({ person, own: assignment.submissions.find(({ studentId }) => studentId === person.id) }))
    .sort((a, b) => order(a) - order(b));

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-bold">{t("title")}</h2>
          <p className="text-muted-foreground tabular-nums">
            {list("handedIn", { count: assignment.submissions.length, total: people.length })}
          </p>
        </div>
        <PublishScores assignment={assignment} canGrade={role === "lecturer"} waiting={countWaiting(assignment)} />
      </div>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <DataTable
          label={t("title")}
          rows={rows}
          rowKey={({ person }) => person.id}
          columns={[
            {
              key: "student",
              label: t("student"),
              isTitle: true,
              cell: ({ person }) => <Person name={person.name} detail={person.nim} />,
            },
            {
              key: "time",
              label: t("time"),
              cell: ({ own }) =>
                own ? (
                  <span className="tabular-nums">
                    {moment(own.submittedAt)}
                    {isLate(own.submittedAt, assignment.dueAt) ? (
                      <span className="block font-medium text-late">{t("late")}</span>
                    ) : null}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{t("none")}</span>
                ),
            },
            {
              key: "score",
              label: t("score"),
              isNumber: true,
              cell: ({ own }) =>
                own && own.score !== null ? (
                  <>
                    {format.number(own.score)}
                    <DraftNote isShown={own.isDraft && !assignment.scoresPublishedAt} />
                  </>
                ) : own ? (
                  t("ungraded")
                ) : null,
            },
            {
              key: "actions",
              label: t("actions"),
              isAction: true,
              cell: ({ person, own }) =>
                own ? (
                  <>
                    <Button asChild variant="outline">
                      <a
                        href={`/api/files/submission/${own.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t("openOne", { name: person.name })}
                      >
                        {t("open")}
                      </a>
                    </Button>
                    {canGrade(role, assignment, own) ? (
                      <GradeDialog
                        isDraft={role === "assistant"}
                        submissionId={own.id}
                        name={person.name}
                        score={own.score}
                        feedback={own.feedback}
                        rubric={assignment.rubric}
                        points={own.points}
                      />
                    ) : null}
                  </>
                ) : null,
            },
          ]}
        />
      )}
    </section>
  );
}
