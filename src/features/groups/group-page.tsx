import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { GroupDiscussion } from "@/features/discussions/group-discussion";
import { BackLink, classPath, type ClassRole } from "@/features/learning/class-frame";
import { DueLine } from "@/features/learning/due-line";
import { getAssignment, getClass } from "@/features/learning/queries";
import { LONG_DAY, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";

import { targetsFor } from "./group-board";
import { PlaceDialog } from "./place-dialog";
import { getGroups, getGroupTasks } from "./queries";
import { TaskDialog, TaskList } from "./task-list";

type Props = {
  role: Exclude<ClassRole, "assistant">;
  profileId: string;
  classId: string;
  assignmentId: string;
  groupId: string;
};

/** One group: its members, its work, and its to-do list. For its members, the lecturer, and admins. */
export async function GroupPage({ role, profileId, classId, assignmentId, groupId }: Props) {
  const [found, assignment] = await Promise.all([
    getClass(classId, role, profileId),
    getAssignment(assignmentId, classId),
  ]);
  if (!found || !assignment?.groupRules) notFound();
  const groups = await getGroups(assignment.id);
  const group = groups.find(({ id }) => id === groupId);
  if (!group || (role === "student" && !group.isMine)) notFound();

  const t = await getTranslations("groups");
  const learning = await getTranslations("learning");
  const format = await getFormatter();
  const locale = await getLocale();
  const tasks = await getGroupTasks(group.id);
  const rules = assignment.groupRules;
  const isFinal = assignment.scoresPublishedAt !== null;
  const canEditTasks = role === "student" && !isFinal;
  const canMove = role === "lecturer" && !isFinal && !group.hasSubmitted;
  const work = assignment.submissions.find((row) => group.members.some(({ id }) => id === row.studentId));
  const assignmentPath = `${classPath(role, classId)}/assignments/${assignment.id}`;

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={assignmentPath}>{t("back")}</BackLink>
      <div>
        <h1 className="text-xl font-bold">{t("name", { number: group.number })}</h1>
        <p className="[overflow-wrap:anywhere]">{assignment.title}</p>
        <p className="text-muted-foreground">
          {learning("classLine", { code: localized(found.name, locale), section: found.section })}
        </p>
        <DueLine dueAt={assignment.dueAt} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-8">
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h2 className="text-lg font-bold">{t("tasks.title")}</h2>
                {tasks.length > 0 ? (
                  <p className="text-muted-foreground tabular-nums">
                    {t("tasks.progress", { done: tasks.filter(({ isDone }) => isDone).length, total: tasks.length })}
                  </p>
                ) : null}
                {role === "student" ? <p className="text-sm text-muted-foreground">{t("tasks.lecturerNote")}</p> : null}
              </div>
              {canEditTasks ? <TaskDialog groupId={group.id} members={group.members} /> : null}
            </div>
            <TaskList groupId={group.id} tasks={tasks} members={group.members} canEdit={canEditTasks} />
          </section>
          {role === "admin" ? null : (
            <GroupDiscussion role={role} groupId={group.id} path={`${assignmentPath}/groups/${group.id}`} />
          )}
        </div>

        <div className="flex flex-col gap-6 max-lg:order-first">
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-bold">{t("members")}</h2>
            <p className="text-sm text-muted-foreground tabular-nums">
              {t("memberCount", { count: group.members.length, max: rules.max })}
            </p>
            <ul className="divide-y rounded-md border bg-surface">
              {group.members.map((member) => (
                <li key={member.id} className="flex min-h-11 items-center justify-between gap-4 px-4 py-2">
                  <Person name={member.name} />
                  {canMove ? (
                    <PlaceDialog
                      assignmentId={assignment.id}
                      student={member}
                      targets={targetsFor(groups, rules, group.id)}
                      max={rules.max}
                      hasGroup
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t("work")}</h2>
            <p className="[overflow-wrap:anywhere] tabular-nums">
              {group.submittedAt
                ? t("submittedBy", {
                    name: group.submittedBy ?? "",
                    time: format.dateTime(new Date(group.submittedAt), { ...LONG_DAY, ...TIME }),
                  })
                : t("notSubmitted")}
            </p>
            {work ? (
              <Button asChild variant="outline" className="self-start">
                <a href={`/api/files/submission/${work.id}`} target="_blank" rel="noopener noreferrer">
                  {learning("grading.open")}
                </a>
              </Button>
            ) : role === "student" ? (
              <Button asChild variant="outline" className="self-start">
                <Link href={assignmentPath}>{t("submitHere")}</Link>
              </Button>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
