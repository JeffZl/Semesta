"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Select } from "@/components/ui/select";
import type { LearningError } from "@/features/learning/schemas";

import { placeInGroup } from "./actions";

type Props = {
  assignmentId: string;
  student: { id: string; name: string };
  /** Groups with room, without the student's own. */
  targets: readonly { id: string; number: number; size: number }[];
  max: number;
  /** Someone who already has a group can also be taken out of it. */
  hasGroup: boolean;
};

export function PlaceDialog({ assignmentId, student, targets, max, hasGroup }: Props) {
  const t = useTranslations("groups.board");
  const errors = useTranslations("errors.learning");
  const title = t(hasGroup ? "moveOne" : "placeOne", { name: student.name });
  return (
    <ActionDialog<LearningError>
      label={t(hasGroup ? "move" : "place")}
      name={title}
      title={title}
      variant="outline"
      errorText={(code) => errors(code)}
      save={(form) => placeInGroup(assignmentId, student.id, String(form.get("target") ?? ""))}
    >
      {() => (
        <FormField label={t("target")} hint={t("placeHint")}>
          {(field) => (
            <Select name="target" {...field}>
              {targets.map(({ id, number, size }) => (
                <option key={id} value={id}>
                  {t("targetGroup", { number, count: size, max })}
                </option>
              ))}
              <option value="new">{t("targetNew")}</option>
              {hasGroup ? <option value="none">{t("targetNone")}</option> : null}
            </Select>
          )}
        </FormField>
      )}
    </ActionDialog>
  );
}
