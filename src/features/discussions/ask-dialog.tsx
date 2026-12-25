"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { LearningError } from "@/features/learning/schemas";

import { askQuestion } from "./actions";
import { LONGEST_POST } from "./schemas";

export function AskDialog({ classId }: { classId: string }) {
  const t = useTranslations("discussion");
  const errors = useTranslations("errors.learning");
  return (
    <div>
      <ActionDialog<LearningError>
        label={t("ask")}
        title={t("ask")}
        body={t("askHint")}
        submit={t("askSubmit")}
        errorText={(code) => errors(code)}
        fieldCodes={["title_required", "body_required", "too_long"]}
        save={(form) =>
          askQuestion({ classId, title: String(form.get("title") ?? ""), body: String(form.get("body") ?? "") })
        }
      >
        {(error) => (
          <>
            <FormField label={t("questionTitle")} error={error("title_required")}>
              {(field) => <Input name="title" maxLength={200} {...field} />}
            </FormField>
            <FormField label={t("questionBody")} error={error("body_required", "too_long")}>
              {(field) => <Textarea name="body" maxLength={LONGEST_POST} className="min-h-32" {...field} />}
            </FormField>
          </>
        )}
      </ActionDialog>
    </div>
  );
}
