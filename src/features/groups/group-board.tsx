import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { classPath, type ClassRole } from "@/features/learning/class-frame";
import { canGrade, DraftNote } from "@/features/learning/draft-note";
import { PublishScores } from "@/features/learning/publish-scores";
import { countWaiting, getClassPeople, type Assignment } from "@/features/learning/queries";
import { TIME } from "@/i18n/formats";
import { isLate } from "@/lib/academic/assignments";
import { canChooseGroup, splitGroupScores, type GroupRules } from "@/lib/academic/groups";
import { sumPoints } from "@/lib/academic/rubric";

import { FillButton } from "./fill-button";
import { GroupGradeDialog } from "./group-grade-dialog";
import { GroupRulesLine } from "./group-rules-line";
import { PlaceDialog } from "./place-dialog";
import { getGroups, type ProjectGroup } from "./queries";

type Props = { role: Exclude<ClassRole, "student">; assignment: Assignment; rules: GroupRules };

export const targetsFor = (groups: readonly ProjectGroup[], rules: GroupRules, ownId?: string) =>
  groups
    .filter(({ id, members }) => id !== ownId && members.length < rules.max)
    .map(({ id, number, members }) => ({ id, number, size: members.length }));

/** For the lecturer: who has no group yet, and the work and score of every group. */
export async function GroupBoard({ role, assignment, rules }: Props) {
  const t = await getTranslations("groups");
  const grading = await getTranslations("learning.grading");
  const format = await getFormatter();
  const [groups, people] = await Promise.all([getGroups(assignment.id), getClassPeople(assignment.classId)]);
  const placed = new Set(assignment.placed.map(({ studentId }) => studentId));
  const unplaced = people.filter(({ id }) => !placed.has(id));
  const isFinal = assignment.scoresPublishedAt !== null;
  const canEdit = role === "lecturer" && !isFinal;
  const canChoose = canChooseGroup(rules, new Date()) && !isFinal;
  const moment = (value: string) => format.dateTime(new Date(value), { day: "numeric", month: "short", ...TIME });
  const workOf = new Map(assignment.submissions.map((row) => [row.studentId, row]));

  const rows = groups.map((group) => {
    const work = group.members.flatMap(({ id }) => workOf.get(id) ?? []);
    const points = work.find((row) => row.points !== null)?.points ?? null;
    // With a rubric the score of the group is the sum of its points, whatever its members have.
    const { score, exceptions } = splitGroupScores(work, points && sumPoints(Object.values(points)));
    return {
      group,
      file: work[0],
      score,
      points,
      exceptions,
      isDraft: work.some((row) => row.isDraft),
      feedback: work.find((row) => row.score !== null)?.feedback ?? "",
    };
  });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-bold">{t("title")}</h2>
          <p className="text-muted-foreground tabular-nums">{t("board.summary", { groups: groups.length })}</p>
          <GroupRulesLine rules={rules} canChoose={canChoose} />
        </div>
        <PublishScores assignment={assignment} canGrade={role === "lecturer"} waiting={countWaiting(assignment)} />
      </div>

      {unplaced.length === 0 ? (
        isFinal || people.length === 0 ? null : (
          <p>{t("board.allPlaced")}</p>
        )
      ) : (
        <div className="flex flex-col gap-3 rounded-md border bg-surface p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <h3 className="font-medium md:py-2">{t("board.unplaced", { count: unplaced.length })}</h3>
            {canEdit ? <FillButton assignmentId={assignment.id} count={unplaced.length} /> : null}
          </div>
          <ul className="grid gap-x-6 md:grid-cols-2">
            {unplaced.map((person) => (
              <li key={person.id} className="flex min-h-11 items-center justify-between gap-4 border-t py-2">
                <Person name={person.name} />
                {canEdit ? (
                  <PlaceDialog
                    assignmentId={assignment.id}
                    student={{ id: person.id, name: person.name }}
                    targets={targetsFor(groups, rules)}
                    max={rules.max}
                    hasGroup={false}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="text-muted-foreground">{t("board.empty")}</p>
      ) : (
        <DataTable
          label={t("title")}
          rows={rows}
          rowKey={({ group }) => group.id}
          columns={[
            {
              key: "group",
              label: t("board.group"),
              isTitle: true,
              // The names are here as well, because a column of their own is too narrow on a tablet.
              cell: ({ group, exceptions }) => (
                <div className="[overflow-wrap:break-word]">
                  {role === "assistant" ? (
                    t("name", { number: group.number })
                  ) : (
                    <Link
                      href={`${classPath(role, assignment.classId)}/assignments/${assignment.id}/groups/${group.id}`}
                      aria-label={t("openOne", { number: group.number })}
                      className="inline-flex min-h-11 min-w-11 items-center whitespace-nowrap underline-offset-4 hover:underline"
                    >
                      {t("name", { number: group.number })}
                    </Link>
                  )}
                  <p className="pb-1 text-sm font-normal tabular-nums">
                    {group.members
                      .map(({ id, name }) => {
                        const own = exceptions.get(id);
                        return own === undefined ? name : t("board.except", { name, score: format.number(own) });
                      })
                      .join(", ")}
                  </p>
                  {group.members.length < rules.min && !isFinal ? (
                    <p className="pb-1 text-sm text-late">{t("board.tooSmall", { min: rules.min })}</p>
                  ) : null}
                </div>
              ),
            },
            {
              key: "time",
              label: grading("time"),
              cell: ({ group }) =>
                group.submittedAt ? (
                  <span className="tabular-nums">
                    {moment(group.submittedAt)}
                    {isLate(group.submittedAt, assignment.dueAt) ? (
                      <span className="block font-medium text-late">{grading("late")}</span>
                    ) : null}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{grading("none")}</span>
                ),
            },
            {
              key: "score",
              label: grading("score"),
              isNumber: true,
              cell: ({ group, score, isDraft }) =>
                score !== null ? (
                  <>
                    {format.number(score)}
                    <DraftNote isShown={isDraft && !isFinal} />
                  </>
                ) : group.hasSubmitted ? (
                  grading("ungraded")
                ) : null,
            },
            {
              key: "actions",
              label: grading("actions"),
              isAction: true,
              cell: ({ group, file, score, points, exceptions, feedback, isDraft }) =>
                file ? (
                  <>
                    <Button asChild variant="outline">
                      <a
                        href={`/api/files/submission/${file.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t("board.openFile", { number: group.number })}
                      >
                        {grading("open")}
                      </a>
                    </Button>
                    {canGrade(role, assignment, { score, isDraft }) ? (
                      <GroupGradeDialog
                        isDraft={role === "assistant"}
                        group={{ id: group.id, number: group.number }}
                        score={score}
                        feedback={feedback}
                        rubric={assignment.rubric}
                        points={points}
                        members={group.members.map((member) => ({
                          ...member,
                          exception: exceptions.get(member.id) ?? null,
                        }))}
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
