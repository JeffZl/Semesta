import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { classPath } from "@/features/learning/class-frame";
import { ConfirmButton } from "@/features/learning/confirm-button";
import type { Assignment } from "@/features/learning/queries";
import { canChooseGroup, type GroupRules } from "@/lib/academic/groups";

import { createGroup, joinGroup, leaveGroup } from "./actions";
import { GroupRulesLine } from "./group-rules-line";
import { getGroups } from "./queries";
import { RunButton } from "./run-button";

type Props = { assignment: Assignment; rules: GroupRules };

/** For a student: their own group, or the groups they can still join. */
export async function OwnGroup({ assignment, rules }: Props) {
  const t = await getTranslations("groups");
  const groups = await getGroups(assignment.id);
  const own = groups.find(({ isMine }) => isMine);
  const canChoose = canChooseGroup(rules, new Date()) && !assignment.scoresPublishedAt;

  if (own) {
    return (
      <section className="flex max-w-160 flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
        <div>
          <h2 className="text-lg font-bold">{t("name", { number: own.number })}</h2>
          <GroupRulesLine rules={rules} canChoose={canChoose} />
        </div>
        <ul aria-label={t("members")} className="flex flex-col gap-1">
          {own.members.map(({ id, name }) => (
            <li key={id} className="[overflow-wrap:anywhere]">
              {name}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href={`${classPath("student", assignment.classId)}/assignments/${assignment.id}/groups/${own.id}`}>
              {t("open")}
            </Link>
          </Button>
          {canChoose && !own.hasSubmitted ? (
            <ConfirmButton
              label={t("leave")}
              title={t("leaveTitle", { number: own.number })}
              body={t("leaveBody")}
              confirm={t("leave")}
              action={leaveGroup.bind(null, assignment.id)}
            />
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section className="flex max-w-160 flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">{t("none")}</h2>
        <p>{t(canChoose ? "noneChoose" : "noneWait")}</p>
        <GroupRulesLine rules={rules} canChoose={canChoose} />
      </div>
      {canChoose ? (
        <>
          {groups.length === 0 ? (
            <p className="text-muted-foreground">{t("noGroups")}</p>
          ) : (
            <ul className="divide-y border-y">
              {groups.map((group) => {
                const isFull = group.members.length >= rules.max;
                return (
                  <li key={group.id} className="flex items-start justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <h3 className="font-medium">{t("name", { number: group.number })}</h3>
                      <p className="text-sm text-muted-foreground tabular-nums">
                        {t("memberCount", { count: group.members.length, max: rules.max })}
                      </p>
                      <p className="text-sm [overflow-wrap:anywhere]">
                        {group.members.map(({ name }) => name).join(", ")}
                      </p>
                    </div>
                    {isFull || group.hasSubmitted ? (
                      <p className="shrink-0 py-3 text-sm text-muted-foreground">
                        {t(group.hasSubmitted ? "done" : "full")}
                      </p>
                    ) : (
                      <RunButton
                        variant="outline"
                        name={t("joinOne", { number: group.number })}
                        action={joinGroup.bind(null, group.id)}
                      >
                        {t("join")}
                      </RunButton>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <RunButton action={createGroup.bind(null, assignment.id)}>{t("create")}</RunButton>
        </>
      ) : null}
    </section>
  );
}
