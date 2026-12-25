"use client";

import { useTranslations } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";

import { ActionDialog } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ConfirmButton } from "@/features/learning/confirm-button";
import type { LearningError } from "@/features/learning/schemas";
import { cn } from "@/lib/utils";

import { deleteGroupTask, saveGroupTask, setGroupTaskDone } from "./actions";
import type { GroupMember, GroupTask } from "./queries";

type Props = {
  groupId: string;
  tasks: readonly GroupTask[];
  members: readonly GroupMember[];
  /** Only members change the list, until the scores are published. */
  canEdit: boolean;
};

/** Who does what in a group. */
export function TaskList({ groupId, tasks, members, canEdit }: Props) {
  const t = useTranslations("groups.tasks");
  if (tasks.length === 0) return <p className="text-muted-foreground">{t(canEdit ? "empty" : "emptyReader")}</p>;
  const nameOf = new Map(members.map(({ id, name }) => [id, name]));
  return (
    <ul className="divide-y rounded-md border bg-surface">
      {tasks.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          assignee={(task.assigneeId && nameOf.get(task.assigneeId)) || null}
          actions={
            canEdit ? (
              <>
                <TaskDialog groupId={groupId} members={members} task={task} />
                <ConfirmButton
                  isIcon
                  label={t("delete", { title: task.title })}
                  title={t("deleteTitle", { title: task.title })}
                  body={t("deleteBody")}
                  confirm={t("confirmDelete")}
                  action={deleteGroupTask.bind(null, task.id)}
                />
              </>
            ) : null
          }
        />
      ))}
    </ul>
  );
}

function TaskRow({ task, assignee, actions }: { task: GroupTask; assignee: string | null; actions: React.ReactNode }) {
  const t = useTranslations("groups.tasks");
  const errors = useTranslations("errors.learning");
  const [isDone, showDone] = useOptimistic(task.isDone);
  const [error, setError] = useState<LearningError>();
  const [, startTransition] = useTransition();
  const text = (
    <span className="min-w-0">
      <span className={cn("block [overflow-wrap:anywhere]", isDone && "text-muted-foreground line-through")}>
        {task.title}
      </span>
      <span className="block text-sm text-muted-foreground">
        {assignee ?? t("nobody")}
        {actions ? null : <span className="block">{t(isDone ? "done" : "open")}</span>}
      </span>
    </span>
  );

  return (
    <li className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        {actions ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={isDone}
              onChange={(event) => {
                const next = event.target.checked;
                startTransition(async () => {
                  showDone(next);
                  const result = await setGroupTaskDone(task.id, next);
                  setError(result.ok ? undefined : result.code);
                });
              }}
              className="size-5 shrink-0 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            {text}
          </label>
        ) : (
          text
        )}
        <p role="alert" className="text-sm text-destructive empty:hidden">
          {error ? errors(error) : null}
        </p>
      </div>
      {actions ? <div className="flex shrink-0 gap-2 max-md:pl-8">{actions}</div> : null}
    </li>
  );
}

/** Adds something to do, or changes it. */
export function TaskDialog({
  groupId,
  members,
  task,
}: {
  groupId: string;
  members: readonly GroupMember[];
  task?: GroupTask;
}) {
  const t = useTranslations("groups.tasks");
  const errors = useTranslations("errors.learning");
  return (
    <ActionDialog<LearningError>
      label={t(task ? "edit" : "add")}
      name={task ? t("editOne", { title: task.title }) : undefined}
      title={task ? t("editOne", { title: task.title }) : t("add")}
      submit={t(task ? "save" : "add")}
      variant={task ? "outline" : "default"}
      errorText={(code) => errors(code)}
      fieldCodes={["title_required"]}
      save={(form) =>
        saveGroupTask({
          groupId,
          taskId: task?.id ?? null,
          title: String(form.get("title") ?? ""),
          assigneeId: String(form.get("assignee") ?? ""),
        })
      }
    >
      {(error) => (
        <>
          <FormField label={t("name")} error={error("title_required")}>
            {(field) => <Input name="title" defaultValue={task?.title} {...field} />}
          </FormField>
          <FormField label={t("assignee")}>
            {(field) => (
              <Select name="assignee" defaultValue={task?.assigneeId ?? ""} {...field}>
                <option value="">{t("nobody")}</option>
                {members.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </>
      )}
    </ActionDialog>
  );
}
