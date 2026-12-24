import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { submissionState } from "@/lib/academic/assignments";
import { addDays, jakartaDate } from "@/lib/academic/dates";

import { AssignmentDialog } from "./assignment-dialog";
import { classPath, type ClassRole } from "./class-frame";
import { DueLine } from "./due-line";
import { getAssignments, getClassPeople, timingOf, type ClassSummary } from "./queries";
import { sessionOptions } from "./session-options";

export async function AssignmentsTab({ role, found }: { role: ClassRole; found: ClassSummary }) {
  const t = await getTranslations("learning.assignments");
  const [assignments, people, sessions] = await Promise.all([
    getAssignments([found.id]),
    role === "student" ? [] : getClassPeople(found.id),
    sessionOptions(found.sessions),
  ]);
  const now = new Date();
  const today = jakartaDate(now);

  return (
    <div className="flex flex-col gap-4">
      {role === "lecturer" ? (
        <AssignmentDialog classId={found.id} sessions={sessions} defaultDueDate={addDays(today, 7)} />
      ) : null}
      {assignments.length === 0 ? <p className="text-muted-foreground">{t("empty")}</p> : null}
      {assignments.length > 0 ? (
        <ul className="divide-y rounded-md border bg-surface">
          {assignments.toReversed().map((item) => {
            const waiting = item.submissions.filter(({ score }) => score === null).length;
            return (
              <li key={item.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <h2 className="font-medium">
                    <Link
                      href={`${classPath(role, found.id)}/assignments/${item.id}`}
                      className="inline-flex min-h-11 min-w-11 items-center [overflow-wrap:anywhere] underline-offset-4 hover:underline"
                    >
                      {item.title}
                    </Link>
                  </h2>
                  <DueLine dueAt={item.dueAt} />
                </div>
                {role === "student" ? (
                  <div>
                    <StatusBadge
                      status={`assignment.${submissionState(
                        timingOf(item),
                        now,
                        (moment) => jakartaDate(new Date(moment)) === today,
                      )}`}
                    />
                  </div>
                ) : (
                  <p className="shrink-0 text-sm tabular-nums md:text-right">
                    {t("handedIn", { count: item.submissions.length, total: people.length })}
                    <span className="block text-muted-foreground">
                      {item.scoresPublishedAt ? t("published") : t("toGrade", { count: waiting })}
                    </span>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
