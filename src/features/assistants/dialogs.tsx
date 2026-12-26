"use client";

import { useTranslations } from "next-intl";

import { ActionDialog, type ActionDialogProps } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import {
  apply,
  decide,
  deleteHours,
  deleteVacancy,
  endPosition,
  reviewHours,
  saveClassVacancy,
  saveHours,
  saveUnitVacancy,
  withdrawApplication,
} from "./actions";
import type { AssistantError } from "./errors";
import type { HoursEntry } from "./queries";

/** The shared dialog with the error texts of this feature. */
function AssistantDialog(props: Omit<ActionDialogProps<AssistantError>, "errorText">) {
  const errors = useTranslations("errors.assistants");
  return <ActionDialog<AssistantError> {...props} errorText={errors} />;
}

type FieldError = (...codes: AssistantError[]) => string | null;
export type VacancyFields = {
  id: string;
  unit: string;
  location: string;
  shifts: string;
  description: string;
  places: number;
  /** The last day to apply. */
  closesOn: string;
};

const COMMON_CODES = ["description_required", "invalid_places", "places_taken", "invalid_deadline"] as const;

function CommonFields({ vacancy, error }: { vacancy?: VacancyFields; error: FieldError }) {
  const t = useTranslations("assistants.vacancy");
  return (
    <>
      <FormField label={t("description")} hint={t("descriptionHint")} error={error("description_required")}>
        {(field) => (
          <Textarea {...field} name="description" rows={4} maxLength={2000} defaultValue={vacancy?.description} />
        )}
      </FormField>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField label={t("places")} hint={t("placesHint")} error={error("invalid_places", "places_taken")}>
          {(field) => <Input {...field} name="places" inputMode="numeric" defaultValue={vacancy?.places ?? 1} />}
        </FormField>
        <FormField label={t("closesOn")} error={error("invalid_deadline")}>
          {(field) => <Input {...field} type="date" name="closesOn" defaultValue={vacancy?.closesOn} />}
        </FormField>
      </div>
    </>
  );
}

type ClassOption = { id: string; label: string };

/** For the lecturer: a vacancy for one of the own classes. The class of an existing one stays. */
export function ClassVacancyDialog({
  classes,
  vacancy,
  name,
}: {
  classes: readonly ClassOption[];
  vacancy?: VacancyFields;
  name?: string;
}) {
  const t = useTranslations("assistants.vacancy");
  return (
    <AssistantDialog
      label={t(vacancy ? "edit" : "open")}
      submit={t(vacancy ? "save" : "open")}
      name={name && t("editOne", { name })}
      title={name ? t("editOne", { name }) : t("openTitle")}
      body={vacancy ? undefined : t("classBody")}
      variant={vacancy ? "outline" : "default"}
      fieldCodes={["class_required", "vacancy_exists", "class_over", ...COMMON_CODES]}
      save={(form) =>
        saveClassVacancy({ classId: classes[0]?.id, ...Object.fromEntries(form), vacancyId: vacancy?.id ?? null })
      }
    >
      {(error) => (
        <>
          {vacancy ? null : (
            <FormField label={t("class")} error={error("class_required", "vacancy_exists", "class_over")}>
              {(field) => (
                <Select {...field} name="classId" defaultValue={classes.length === 1 ? classes[0]!.id : ""}>
                  <option value="" disabled>
                    {t("pickClass")}
                  </option>
                  {classes.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          )}
          <CommonFields vacancy={vacancy} error={error} />
        </>
      )}
    </AssistantDialog>
  );
}

/** For the admin: a vacancy at the library, a lab, or an office. */
export function UnitVacancyDialog({ vacancy }: { vacancy?: VacancyFields }) {
  const t = useTranslations("assistants.vacancy");
  const title = vacancy ? t("editOne", { name: vacancy.unit }) : t("openTitle");
  return (
    <AssistantDialog
      label={t(vacancy ? "edit" : "open")}
      submit={t(vacancy ? "save" : "open")}
      name={vacancy && title}
      title={title}
      body={vacancy ? undefined : t("unitBody")}
      variant={vacancy ? "outline" : "default"}
      fieldCodes={["unit_required", "location_required", "shifts_required", ...COMMON_CODES]}
      save={(form) => saveUnitVacancy({ ...Object.fromEntries(form), vacancyId: vacancy?.id ?? null })}
    >
      {(error) => (
        <>
          <FormField label={t("unit")} hint={t("unitHint")} error={error("unit_required")}>
            {(field) => <Input {...field} name="unit" maxLength={200} defaultValue={vacancy?.unit} />}
          </FormField>
          <FormField label={t("location")} error={error("location_required")}>
            {(field) => <Input {...field} name="location" maxLength={200} defaultValue={vacancy?.location} />}
          </FormField>
          <FormField label={t("shifts")} hint={t("shiftsHint")} error={error("shifts_required")}>
            {(field) => <Textarea {...field} name="shifts" rows={2} maxLength={500} defaultValue={vacancy?.shifts} />}
          </FormField>
          <CommonFields vacancy={vacancy} error={error} />
        </>
      )}
    </AssistantDialog>
  );
}

type About = { id: string; name: string };

export function DeleteVacancyDialog({ id, name }: About) {
  const t = useTranslations("assistants.vacancy");
  return (
    <AssistantDialog
      label={t("delete")}
      name={t("deleteOne", { name })}
      title={t("deleteOne", { name })}
      body={t("deleteBody")}
      variant="outline"
      save={() => deleteVacancy(id)}
    />
  );
}

export function ApplyDialog({ id, name }: About) {
  const t = useTranslations("assistants.apply");
  return (
    <AssistantDialog
      label={t("button")}
      submit={t("send")}
      name={t("one", { name })}
      title={t("one", { name })}
      body={t("body")}
      fieldCodes={["reason_required"]}
      save={(form) => apply({ vacancyId: id, reason: form.get("reason") })}
    >
      {(error) => (
        <FormField label={t("reason")} hint={t("reasonHint")} error={error("reason_required")}>
          {(field) => <Textarea {...field} name="reason" rows={4} maxLength={1000} />}
        </FormField>
      )}
    </AssistantDialog>
  );
}

export function WithdrawDialog({ id, name }: About) {
  const t = useTranslations("assistants.apply");
  return (
    <AssistantDialog
      label={t("withdraw")}
      name={t("withdrawOne", { name })}
      title={t("withdrawOne", { name })}
      body={t("withdrawBody")}
      variant="outline"
      save={() => withdrawApplication(id)}
    />
  );
}

function NoteField({ label, hint, error }: { label: string; hint: string; error: string | null }) {
  return (
    <FormField label={label} hint={hint} error={error}>
      {(field) => <Textarea {...field} name="note" rows={3} maxLength={1000} />}
    </FormField>
  );
}

/** Choosing by the lecturer, or approving by the admin, and the same no for both. */
export function DecideDialogs({ id, student, isChoice }: { id: string; student: string; isChoice: boolean }) {
  const t = useTranslations("assistants.decide");
  const yes = isChoice ? "choose" : "approve";
  return (
    <>
      <AssistantDialog
        label={t(yes)}
        name={t(`${yes}One`, { student })}
        title={t(`${yes}One`, { student })}
        body={t(`${yes}Body`)}
        fieldCodes={["note_required"]}
        save={(form) => decide({ applicationId: id, isAccepted: true, note: form.get("note") })}
      >
        {(error) => <NoteField label={t("note")} hint={t("optional")} error={error("note_required")} />}
      </AssistantDialog>
      <AssistantDialog
        label={t("reject")}
        name={t("rejectOne", { student })}
        title={t("rejectOne", { student })}
        variant="outline"
        fieldCodes={["note_required"]}
        save={(form) => decide({ applicationId: id, isAccepted: false, note: form.get("note") })}
      >
        {(error) => <NoteField label={t("reason")} hint={t("reasonHint")} error={error("note_required")} />}
      </AssistantDialog>
    </>
  );
}

export function EndDialog({ id, student }: { id: string; student: string }) {
  const t = useTranslations("assistants.decide");
  return (
    <AssistantDialog
      label={t("end")}
      name={t("endOne", { student })}
      title={t("endOne", { student })}
      body={t("endBody")}
      variant="outline"
      fieldCodes={["note_required"]}
      save={(form) => endPosition({ applicationId: id, note: form.get("note") })}
    >
      {(error) => <NoteField label={t("reason")} hint={t("reasonHint")} error={error("note_required")} />}
    </AssistantDialog>
  );
}

type HoursProps = { applicationId: string; from: string; until: string; entry?: HoursEntry; date?: string };

/** One day of work. A day that was sent back can be changed. */
export function HoursDialog({ applicationId, from, until, entry, date = "" }: HoursProps) {
  const t = useTranslations("assistants.hours");
  return (
    <AssistantDialog
      label={t(entry ? "edit" : "add")}
      submit={t(entry ? "save" : "add")}
      name={entry && t("editOne", { date })}
      title={entry ? t("editOne", { date }) : t("add")}
      body={entry ? undefined : t("addBody")}
      variant={entry ? "outline" : "default"}
      fieldCodes={["invalid_date", "entry_exists", "invalid_hours", "activity_required"]}
      save={(form) => saveHours({ ...Object.fromEntries(form), applicationId, entryId: entry?.id ?? null })}
    >
      {(error) => (
        <>
          <div className="grid grid-cols-2 gap-4">
            <FormField label={t("date")} error={error("invalid_date", "entry_exists")}>
              {(field) => (
                <Input
                  {...field}
                  type="date"
                  name="workedOn"
                  min={from}
                  max={until}
                  defaultValue={entry?.workedOn ?? until}
                />
              )}
            </FormField>
            <FormField label={t("hours")} hint={t("hoursHint")} error={error("invalid_hours")}>
              {(field) => <Input {...field} name="hours" inputMode="decimal" defaultValue={entry?.hours} />}
            </FormField>
          </div>
          <FormField label={t("activity")} hint={t("activityHint")} error={error("activity_required")}>
            {(field) => (
              <Textarea {...field} name="activity" rows={3} maxLength={1000} defaultValue={entry?.activity} />
            )}
          </FormField>
        </>
      )}
    </AssistantDialog>
  );
}

export function DeleteHoursDialog({ entryId, date }: { entryId: string; date: string }) {
  const t = useTranslations("assistants.hours");
  return (
    <AssistantDialog
      label={t("delete")}
      name={t("deleteOne", { date })}
      title={t("deleteOne", { date })}
      body={t("deleteBody")}
      variant="outline"
      save={() => deleteHours(entryId)}
    />
  );
}

type ConfirmProps = { applicationId: string; entryIds: readonly string[]; label: string; name: string };

export function ConfirmHoursDialog({ applicationId, entryIds, label, name }: ConfirmProps) {
  const t = useTranslations("assistants.hours");
  return (
    <AssistantDialog
      label={label}
      name={name}
      title={name}
      body={t("confirmBody")}
      save={() => reviewHours({ applicationId, entryIds, isConfirmed: true, feedback: "" })}
    />
  );
}

export function ReturnHoursDialog({
  applicationId,
  entryId,
  date,
}: {
  applicationId: string;
  entryId: string;
  date: string;
}) {
  const t = useTranslations("assistants.hours");
  return (
    <AssistantDialog
      label={t("return")}
      name={t("returnOne", { date })}
      title={t("returnOne", { date })}
      variant="outline"
      fieldCodes={["note_required"]}
      save={(form) =>
        reviewHours({ applicationId, entryIds: [entryId], isConfirmed: false, feedback: form.get("note") })
      }
    >
      {(error) => <NoteField label={t("returnNote")} hint={t("returnHint")} error={error("note_required")} />}
    </AssistantDialog>
  );
}
