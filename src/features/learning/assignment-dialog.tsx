"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { closeWithPage, useSaving } from "@/components/use-saving";
import { addDays, jakartaClock, jakartaDate } from "@/lib/academic/dates";
import { LARGEST_GROUP, SMALLEST_GROUP } from "@/lib/academic/groups";

import { saveAssignment } from "./actions";
import { FileField } from "./file-field";
import { FormFooter } from "./form-footer";
import type { SessionOption } from "./material-dialog";
import type { Assignment } from "./queries";
import { assignmentSchema, toLearningError, type AssignmentInput, type LearningError } from "./schemas";
import { uploadFile } from "./use-upload";

type Props = {
  classId: string;
  sessions: readonly SessionOption[];
  /** Filled in for a new assignment: a week from now. */
  defaultDueDate: string;
  assignment?: Omit<Assignment, "submissions" | "placed">;
};

const GROUP_MODES = ["none", "students", "lecturer"] as const;
const SIZES = Array.from({ length: LARGEST_GROUP - SMALLEST_GROUP + 1 }, (_, index) => String(SMALLEST_GROUP + index));
/** Next to which field an error from the server belongs. */
const FIELD_OF: Partial<Record<LearningError, keyof AssignmentInput>> = {
  due_in_past: "dueDate",
  group_size_invalid: "groupMax",
  group_size_in_use: "groupMax",
  group_change_late: "groupMode",
  groups_close_required: "closeDate",
  groups_close_past: "closeDate",
  groups_close_late: "closeDate",
};

const clock = (moment: string) => jakartaClock(new Date(moment));

export function AssignmentDialog(props: Props) {
  const t = useTranslations("learning");
  const [isOpen, setIsOpen] = useState(false);
  const title = t(props.assignment ? "assignments.edit" : "assignments.add");
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant={props.assignment ? "outline" : "default"} className="self-start">
          {props.assignment ? null : <Plus aria-hidden />}
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t("form.close")}>
        <DialogTitle>{title}</DialogTitle>
        <AssignmentForm {...props} onSaved={() => closeWithPage(() => setIsOpen(false))} />
      </DialogContent>
    </Dialog>
  );
}

function AssignmentForm({ classId, sessions, defaultDueDate, assignment, onSaved }: Props & { onSaved: () => void }) {
  const t = useTranslations("learning");
  const groups = useTranslations("groups.settings");
  const errors = useTranslations("errors.learning");
  const dueDate = assignment ? jakartaDate(new Date(assignment.dueAt)) : defaultDueDate;
  const rules = assignment?.groupRules;
  const { isSaving, onSubmit } = useSaving();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<LearningError>();
  const {
    control,
    register,
    setError,
    handleSubmit,
    formState: { errors: found },
  } = useForm<AssignmentInput>({
    resolver: zodResolver(assignmentSchema),
    defaultValues: {
      assignmentId: assignment?.id ?? null,
      classId,
      sessionId: assignment?.sessionId ?? "",
      title: assignment?.title ?? "",
      instructions: assignment?.instructions ?? "",
      dueDate,
      dueTime: assignment ? clock(assignment.dueAt) : "23:59",
      allowLate: assignment?.allowLate ?? false,
      removeAttachment: false,
      groupMode: rules?.mode ?? "none",
      groupMin: String(rules?.min ?? 3),
      groupMax: String(rules?.max ?? 5),
      closeDate: rules?.closesAt ? jakartaDate(new Date(rules.closesAt)) : addDays(dueDate, -4),
      closeTime: rules?.closesAt ? clock(rules.closesAt) : "23:59",
    },
  });
  const groupMode = useWatch({ control, name: "groupMode" });
  const text = (field: keyof AssignmentInput | "root") => {
    const message = found[field]?.message;
    return message ? errors(toLearningError(message)) : null;
  };

  const submit = handleSubmit(async (values) => {
    setFileError(undefined);
    let uploadId: string | null = null;
    if (file) {
      const sent = await uploadFile(file, "materials", classId);
      if (!sent.ok) return setFileError(sent.code);
      uploadId = sent.uploadId;
    }
    const result = await saveAssignment({ ...values, uploadId });
    if (result.ok) return onSaved();
    if (result.code === "file_type" || result.code === "upload_missing") return setFileError(result.code);
    setError(FIELD_OF[result.code] ?? "root", { message: result.code });
  });

  return (
    <form onSubmit={onSubmit(submit)} noValidate className="flex flex-col gap-4">
      <FormField label={t("assignments.title")} error={text("title")}>
        {(field) => <Input {...field} {...register("title")} />}
      </FormField>
      <FormField label={t("assignments.instructions")} error={text("instructions")}>
        {(field) => <Textarea {...field} {...register("instructions")} />}
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField label={t("assignments.dueDate")} error={text("dueDate")}>
          {(field) => <Input type="date" {...field} {...register("dueDate")} />}
        </FormField>
        <FormField label={t("assignments.dueTime")} error={text("dueTime")}>
          {(field) => <Input type="time" {...field} {...register("dueTime")} />}
        </FormField>
      </div>
      <FormField label={groups("mode")} error={text("groupMode")}>
        {(field) => (
          <Select {...field} {...register("groupMode")}>
            {GROUP_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {groups(`modes.${mode}`)}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      {groupMode === "none" ? null : (
        <div className="grid grid-cols-2 gap-4">
          {(["groupMin", "groupMax"] as const).map((name) => (
            <FormField key={name} label={groups(name)} error={text(name)}>
              {(field) => (
                <Select {...field} {...register(name)}>
                  {SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          ))}
        </div>
      )}
      {groupMode === "students" ? (
        <div className="grid grid-cols-2 gap-4">
          <FormField label={groups("closeDate")} hint={groups("closeHint")} error={text("closeDate")}>
            {(field) => <Input type="date" {...field} {...register("closeDate")} />}
          </FormField>
          <FormField label={t("assignments.dueTime")}>
            {(field) => <Input type="time" {...field} {...register("closeTime")} />}
          </FormField>
        </div>
      ) : null}
      <FormField label={t("assignments.session")}>
        {(field) => (
          <Select {...field} {...register("sessionId")}>
            <option value="">{t("assignments.noSession")}</option>
            {sessions.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FileField
        label={t("assignments.attachment")}
        hint={assignment?.hasAttachment ? t("form.keepFile") : undefined}
        error={fileError ? errors(fileError) : null}
        onChange={setFile}
      />
      {assignment?.hasAttachment && !file ? (
        <CheckboxField label={t("assignments.removeAttachment")} {...register("removeAttachment")} />
      ) : null}
      <CheckboxField
        label={t("assignments.allowLate")}
        hint={t("assignments.allowLateHint")}
        {...register("allowLate")}
      />
      <FormFooter error={text("root")} submit={assignment ? t("form.save") : t("assignments.add")} isBusy={isSaving} />
    </form>
  );
}
