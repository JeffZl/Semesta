"use client";

import { useTranslations } from "next-intl";

import { ActionDialog, type ActionDialogProps } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import {
  applyForScholarship,
  approveRelief,
  deleteScholarship,
  endScholarship,
  rejectRelief,
  requestRelief,
  reviewScholarship,
  saveScholarship,
  withdrawRelief,
  withdrawScholarship,
} from "./actions";
import type { AidError, AidResult } from "./errors";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

/** The shared dialog with the error texts of this feature. */
function AidDialog(props: Omit<ActionDialogProps<AidError>, "errorText">) {
  const errors = useTranslations("errors.aid");
  return <ActionDialog<AidError> {...props} errorText={errors} />;
}

type TextProps = Omit<ActionDialogProps<AidError>, "errorText" | "fieldCodes" | "save" | "children"> & {
  fieldLabel: string;
  hint?: string;
  code: "reason_required" | "note_required";
  save: (value: string) => Promise<AidResult>;
};

function TextDialog({ fieldLabel, hint, code, save, ...props }: TextProps) {
  return (
    <AidDialog {...props} fieldCodes={[code]} save={(form) => save(text(form, "text"))}>
      {(error) => (
        <FormField label={fieldLabel} hint={hint} error={error(code)}>
          {(field) => <Textarea {...field} name="text" rows={4} maxLength={1000} />}
        </FormField>
      )}
    </AidDialog>
  );
}

// Scholarships ---------------------------------------------------------------------------------------

/** A scholarship as the form shows it. */
export type ScholarshipFields = {
  id: string;
  title: string;
  description: string;
  percent: number;
  quota: number;
  minimumGpa: string;
  closesOn: string;
};

export function ScholarshipDialog({ scholarship }: { scholarship?: ScholarshipFields }) {
  const t = useTranslations("aid.form");
  return (
    <AidDialog
      label={t(scholarship ? "edit" : "add")}
      name={scholarship ? t("editOne", { title: scholarship.title }) : undefined}
      submit={t(scholarship ? "save" : "add")}
      title={t(scholarship ? "edit" : "add")}
      variant={scholarship ? "outline" : "default"}
      fieldCodes={[
        "title_required",
        "description_too_long",
        "invalid_percent",
        "percent_locked",
        "invalid_quota",
        "quota_too_small",
        "invalid_gpa",
        "invalid_date",
      ]}
      save={(form) => saveScholarship({ ...Object.fromEntries(form), id: scholarship?.id ?? null })}
    >
      {(error) => (
        <>
          <FormField label={t("title")} error={error("title_required")}>
            {(field) => (
              <Input {...field} name="title" maxLength={150} autoComplete="off" defaultValue={scholarship?.title} />
            )}
          </FormField>
          <FormField label={t("description")} hint={t("descriptionHint")} error={error("description_too_long")}>
            {(field) => (
              <Textarea
                {...field}
                name="description"
                rows={3}
                maxLength={1000}
                defaultValue={scholarship?.description}
              />
            )}
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label={t("percent")} error={error("invalid_percent", "percent_locked")}>
              {(field) => (
                <Input
                  {...field}
                  name="percent"
                  inputMode="numeric"
                  maxLength={3}
                  defaultValue={scholarship?.percent ?? 25}
                />
              )}
            </FormField>
            <FormField label={t("quota")} error={error("invalid_quota", "quota_too_small")}>
              {(field) => (
                <Input
                  {...field}
                  name="quota"
                  inputMode="numeric"
                  maxLength={4}
                  defaultValue={scholarship?.quota ?? 10}
                />
              )}
            </FormField>
            <FormField label={t("minimumGpa")} error={error("invalid_gpa")}>
              {(field) => (
                <Input
                  {...field}
                  name="minimumGpa"
                  inputMode="decimal"
                  maxLength={4}
                  defaultValue={scholarship?.minimumGpa ?? "3.00"}
                />
              )}
            </FormField>
            <FormField label={t("closesOn")} error={error("invalid_date")}>
              {(field) => <Input {...field} type="date" name="closesOn" defaultValue={scholarship?.closesOn} />}
            </FormField>
          </div>
        </>
      )}
    </AidDialog>
  );
}

export function DeleteScholarshipDialog({ id, title }: { id: string; title: string }) {
  const t = useTranslations("aid.form");
  return (
    <AidDialog
      label={t("delete")}
      name={t("deleteOne", { title })}
      title={t("deleteOne", { title })}
      body={t("deleteBody")}
      variant="outline"
      save={() => deleteScholarship(id)}
    />
  );
}

export function ApplyDialog({ id, title }: { id: string; title: string }) {
  const t = useTranslations("aid.apply");
  return (
    <TextDialog
      label={t("button")}
      name={t("one", { title })}
      submit={t("send")}
      title={t("one", { title })}
      body={t("body")}
      fieldLabel={t("reason")}
      hint={t("reasonHint")}
      code="reason_required"
      save={(reason) => applyForScholarship({ id, reason })}
    />
  );
}

export function WithdrawApplicationDialog({ id, title }: { id: string; title: string }) {
  const t = useTranslations("aid.apply");
  return (
    <AidDialog
      label={t("withdraw")}
      name={t("withdrawOne", { title })}
      title={t("withdrawOne", { title })}
      body={t("withdrawBody")}
      variant="outline"
      save={() => withdrawScholarship(id)}
    />
  );
}

export function ReviewApplicationDialogs({ id, name, percent }: { id: string; name: string; percent: number }) {
  const t = useTranslations("aid.review");
  return (
    <>
      <AidDialog
        label={t("approve")}
        name={t("approveOne", { name })}
        title={t("approveOne", { name })}
        body={t("approveBody", { percent })}
        save={() => reviewScholarship({ id, isYes: true, note: "" })}
      />
      <TextDialog
        label={t("reject")}
        name={t("rejectOne", { name })}
        title={t("rejectOne", { name })}
        variant="outline"
        fieldLabel={t("note")}
        hint={t("noteHint")}
        code="note_required"
        save={(note) => reviewScholarship({ id, isYes: false, note })}
      />
    </>
  );
}

export function EndScholarshipDialog({ id, name }: { id: string; name: string }) {
  const t = useTranslations("aid.review");
  return (
    <TextDialog
      label={t("end")}
      name={t("endOne", { name })}
      title={t("endOne", { name })}
      body={t("endBody")}
      variant="outline"
      fieldLabel={t("note")}
      hint={t("noteHint")}
      code="note_required"
      save={(note) => endScholarship({ id, note })}
    />
  );
}

// Relief ---------------------------------------------------------------------------------------------

export function ReliefDialog({ billId }: { billId: string }) {
  const t = useTranslations("aid.relief");
  return (
    <TextDialog
      label={t("ask")}
      submit={t("send")}
      title={t("ask")}
      body={t("askBody")}
      variant="outline"
      fieldLabel={t("reason")}
      hint={t("reasonHint")}
      code="reason_required"
      save={(reason) => requestRelief({ billId, reason })}
    />
  );
}

export function WithdrawReliefDialog({ id }: { id: string }) {
  const t = useTranslations("aid.relief");
  return (
    <AidDialog
      label={t("withdraw")}
      title={t("withdraw")}
      body={t("withdrawBody")}
      variant="outline"
      save={() => withdrawRelief(id)}
    />
  );
}

export function ReviewReliefDialogs({ id, name, cost }: { id: string; name: string; cost: string }) {
  const t = useTranslations("aid.relief");
  const review = useTranslations("aid.review");
  return (
    <>
      <AidDialog
        label={t("approve")}
        name={t("approveOne", { name })}
        title={t("approveOne", { name })}
        body={t("approveBody", { cost })}
        fieldCodes={["invalid_amount"]}
        save={(form) => approveRelief({ id, amount: text(form, "amount"), note: text(form, "note") })}
      >
        {(error) => (
          <>
            <FormField label={t("amount")} hint={t("amountHint")} error={error("invalid_amount")}>
              {(field) => <Input {...field} name="amount" inputMode="numeric" autoComplete="off" />}
            </FormField>
            <FormField label={t("optionalNote")} hint={review("noteHint")}>
              {(field) => <Textarea {...field} name="note" rows={3} maxLength={1000} />}
            </FormField>
          </>
        )}
      </AidDialog>
      <TextDialog
        label={t("reject")}
        name={t("rejectOne", { name })}
        title={t("rejectOne", { name })}
        variant="outline"
        fieldLabel={review("note")}
        hint={review("noteHint")}
        code="note_required"
        save={(note) => rejectRelief({ id, note })}
      />
    </>
  );
}
