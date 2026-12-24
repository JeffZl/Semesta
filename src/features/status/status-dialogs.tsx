"use client";

import { useTranslations } from "next-intl";

import { ActionDialog } from "@/components/action-dialog";
import { CountAction } from "@/components/count-action";
import { FormField } from "@/components/ui/form-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SETTABLE_STATUSES, type StudentStatus } from "@/lib/academic/status";

import { closeKrsPeriod, setStatus } from "./actions";
import type { StatusError } from "./errors";

type Props = { student: { id: string; name: string; standing: StudentStatus } };

/** Cuti, Non-Aktif, or Mengundurkan Diri with a reason, or back to Aktif. */
export function StatusDialog({ student }: Props) {
  const t = useTranslations("studentStatus.admin");
  const status = useTranslations("status.student");
  const errors = useTranslations("errors.status");
  const title = t("changeOne", { name: student.name });
  return (
    <ActionDialog<StatusError>
      label={t("change")}
      submit={t("save")}
      name={title}
      title={title}
      body={t("changeBody")}
      variant="outline"
      errorText={errors}
      fieldCodes={["reason_required"]}
      save={(form) =>
        setStatus({ studentId: student.id, status: form.get("status"), reason: String(form.get("reason") ?? "") })
      }
    >
      {(error) => (
        <>
          <FormField label={t("status")}>
            {(field) => (
              <Select {...field} name="status" defaultValue={student.standing}>
                {SETTABLE_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {status(value)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={t("reason")} hint={t("reasonHint")} error={error("reason_required")}>
            {(field) => <Textarea {...field} name="reason" maxLength={300} />}
          </FormField>
        </>
      )}
    </ActionDialog>
  );
}

/** After the KRS period. Everyone without an approved KRS becomes Non-Aktif. */
export function CloseKrsButton({ semesterId }: { semesterId: string }) {
  const t = useTranslations("studentStatus.admin");
  const errors = useTranslations("errors.status");
  return (
    <CountAction
      label={t("close")}
      variant="outline"
      confirm={{ title: t("closeTitle"), body: t("closeBody") }}
      action={() => closeKrsPeriod(semesterId)}
      resultText={(count) => t("closed", { count })}
      errorText={errors}
    />
  );
}
