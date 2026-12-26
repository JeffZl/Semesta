"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ActionDialog, type ActionDialogProps } from "@/components/action-dialog";
import { ScaleField } from "@/components/scale-field";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FileField } from "@/features/learning/file-field";
import { uploadFile } from "@/features/learning/use-upload";
import {
  ACTIVITY_KINDS,
  ACTIVITY_POINTS,
  hasWork,
  MAX_GUESTS,
  OCCUPATIONS,
  TOGA_SIZES,
  WAITING_TIMES,
  type Occupation,
} from "@/lib/academic/graduation";

import {
  cancelSeat,
  decideGraduation,
  deleteCeremony,
  registerCeremony,
  registerGraduation,
  reviewActivity,
  saveCeremony,
  savePeriod,
  setClearance,
  submitActivity,
  submitTracer,
  withdrawActivity,
  withdrawGraduation,
} from "./actions";
import { toGraduationError, type GraduationError, type GraduationResult } from "./errors";
import type { Seat } from "./queries";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

/** The shared dialog with the error texts of this feature. */
function GraduationDialog(props: Omit<ActionDialogProps<GraduationError>, "errorText">) {
  const errors = useTranslations("errors.graduation");
  return <ActionDialog<GraduationError> {...props} errorText={errors} />;
}

type NoteProps = Omit<ActionDialogProps<GraduationError>, "errorText" | "fieldCodes" | "save" | "children"> & {
  noteLabel: string;
  hint?: string;
  save: (note: string) => Promise<GraduationResult>;
};

function NoteDialog({ noteLabel, hint, save, ...props }: NoteProps) {
  return (
    <GraduationDialog {...props} fieldCodes={["note_required"]} save={(form) => save(text(form, "note"))}>
      {(error) => (
        <FormField label={noteLabel} hint={hint} error={error("note_required")}>
          {(field) => <Textarea {...field} name="note" maxLength={1000} />}
        </FormField>
      )}
    </GraduationDialog>
  );
}

// Activity points ------------------------------------------------------------------------------------

export function ActivityDialog({ studentId }: { studentId: string }) {
  const t = useTranslations("graduation.points");
  const [proof, setProof] = useState<File | null>(null);
  return (
    <GraduationDialog
      label={t("add")}
      submit={t("send")}
      title={t("add")}
      body={t("addBody")}
      fieldCodes={["title_required", "invalid_date", "file_required", "file_type", "file_size"]}
      save={async (form) => {
        // Before the upload, so a mistake in the text does not cost a file.
        if (text(form, "title").trim() === "") return { ok: false, code: "title_required" };
        if (text(form, "heldOn") === "") return { ok: false, code: "invalid_date" };
        if (!proof) return { ok: false, code: "file_required" };
        const uploaded = await uploadFile(proof, "activity-proofs", studentId);
        if (!uploaded.ok) return { ok: false, code: toGraduationError(uploaded.code) };
        const result = await submitActivity({ ...Object.fromEntries(form), uploadId: uploaded.uploadId });
        if (result.ok) setProof(null);
        return result;
      }}
    >
      {(error) => (
        <>
          <FormField label={t("kind")}>
            {(field) => (
              <Select {...field} name="kind" defaultValue={ACTIVITY_KINDS[0]}>
                {ACTIVITY_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t("kindOption", { kind: t(`kinds.${kind}`), points: ACTIVITY_POINTS[kind] })}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={t("name")} hint={t("nameHint")} error={error("title_required")}>
            {(field) => <Input {...field} name="title" maxLength={200} autoComplete="off" />}
          </FormField>
          <FormField label={t("date")} error={error("invalid_date")}>
            {(field) => <Input {...field} type="date" name="heldOn" />}
          </FormField>
          <FileField
            label={t("proof")}
            types={t("proofTypes")}
            accept=".pdf,.png,.jpg,.jpeg"
            error={error("file_required", "file_type", "file_size")}
            onChange={setProof}
          />
        </>
      )}
    </GraduationDialog>
  );
}

export function WithdrawActivityDialog({ claimId, title }: { claimId: string; title: string }) {
  const t = useTranslations("graduation.points");
  return (
    <GraduationDialog
      label={t("withdraw")}
      name={t("withdrawOne", { title })}
      title={t("withdrawOne", { title })}
      body={t("withdrawBody")}
      variant="outline"
      save={() => withdrawActivity(claimId)}
    />
  );
}

export function ReviewActivityDialogs({ claimId, title, points }: { claimId: string; title: string; points: number }) {
  const t = useTranslations("graduation.points");
  return (
    <>
      <GraduationDialog
        label={t("approve")}
        name={t("approveOne", { title })}
        title={t("approveOne", { title })}
        body={t("approveBody", { points })}
        save={() => reviewActivity({ id: claimId, isYes: true, note: "" })}
      />
      <NoteDialog
        label={t("reject")}
        name={t("rejectOne", { title })}
        title={t("rejectOne", { title })}
        variant="outline"
        noteLabel={t("reason")}
        hint={t("reasonHint")}
        save={(note) => reviewActivity({ id: claimId, isYes: false, note })}
      />
    </>
  );
}

// Yudisium -------------------------------------------------------------------------------------------

type ClearanceProps = { studentId: string; kind: "library" | "lab"; isCleared: boolean | null };

export function ClearanceDialogs({ studentId, kind, isCleared }: ClearanceProps) {
  const t = useTranslations("graduation.clearance");
  const name = t(kind);
  return (
    <>
      {isCleared === true ? null : (
        <GraduationDialog
          label={t("clear")}
          name={t("clearOne", { name })}
          title={t("clearOne", { name })}
          body={t("clearBody")}
          save={() => setClearance({ id: studentId, kind, isYes: true, note: "" })}
        />
      )}
      <NoteDialog
        label={t("block")}
        name={t("blockOne", { name })}
        title={t("blockOne", { name })}
        variant="outline"
        noteLabel={t("note")}
        hint={t("noteHint")}
        save={(note) => setClearance({ id: studentId, kind, isYes: false, note })}
      />
    </>
  );
}

export function PeriodDialog({ period }: { period: { opensOn: string; closesOn: string } | null }) {
  const t = useTranslations("graduation.period");
  return (
    <GraduationDialog
      label={t(period ? "edit" : "openAction")}
      submit={t(period ? "save" : "openAction")}
      title={t(period ? "edit" : "openAction")}
      body={t("body")}
      variant={period ? "outline" : "default"}
      fieldCodes={["invalid_dates"]}
      save={(form) => savePeriod(Object.fromEntries(form))}
    >
      {(error) => (
        <>
          <FormField label={t("opensOn")} error={error("invalid_dates")}>
            {(field) => <Input {...field} type="date" name="opensOn" defaultValue={period?.opensOn} />}
          </FormField>
          <FormField label={t("closesOn")}>
            {(field) => <Input {...field} type="date" name="closesOn" defaultValue={period?.closesOn} />}
          </FormField>
        </>
      )}
    </GraduationDialog>
  );
}

export function RegisterGraduationDialog() {
  const t = useTranslations("graduation.yudisium");
  return (
    <GraduationDialog
      label={t("register")}
      title={t("register")}
      body={t("registerBody")}
      save={() => registerGraduation()}
    />
  );
}

export function WithdrawGraduationDialog() {
  const t = useTranslations("graduation.yudisium");
  return (
    <GraduationDialog
      label={t("withdraw")}
      title={t("withdraw")}
      body={t("withdrawBody")}
      variant="outline"
      save={() => withdrawGraduation()}
    />
  );
}

export function DecideDialogs(props: { registrationId: string; student: string; isReady: boolean }) {
  const { registrationId: id, student, isReady } = props;
  const t = useTranslations("graduation.decide");
  return (
    <>
      {isReady ? (
        <GraduationDialog
          label={t("approve")}
          title={t("approveOne", { name: student })}
          body={t("approveBody")}
          save={() => decideGraduation({ id, isYes: true, note: "" })}
        />
      ) : null}
      <NoteDialog
        label={t("reject")}
        title={t("rejectOne", { name: student })}
        variant="outline"
        noteLabel={t("reason")}
        hint={t("reasonHint")}
        save={(note) => decideGraduation({ id, isYes: false, note })}
      />
    </>
  );
}

// Wisuda ---------------------------------------------------------------------------------------------

/** The wisuda as the form shows it, with days and hours in Jakarta. */
export type CeremonyFields = {
  id: string;
  location: string;
  date: string;
  startTime: string;
  endTime: string;
  closesOn: string;
  quota: number;
};

export function CeremonyDialog({ ceremony }: { ceremony?: CeremonyFields }) {
  const t = useTranslations("graduation.ceremony.form");
  return (
    <GraduationDialog
      label={t(ceremony ? "edit" : "add")}
      submit={t(ceremony ? "save" : "add")}
      title={t(ceremony ? "edit" : "add")}
      body={ceremony ? t("changeHint") : undefined}
      variant={ceremony ? "outline" : "default"}
      fieldCodes={["location_required", "invalid_dates", "invalid_quota", "quota_too_small"]}
      save={(form) => saveCeremony({ ...Object.fromEntries(form), ceremonyId: ceremony?.id ?? null })}
    >
      {(error) => (
        <>
          <FormField label={t("location")} error={error("location_required")}>
            {(field) => <Input {...field} name="location" maxLength={200} defaultValue={ceremony?.location} />}
          </FormField>
          <FormField label={t("date")} error={error("invalid_dates")}>
            {(field) => <Input {...field} type="date" name="date" defaultValue={ceremony?.date} />}
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label={t("startTime")}>
              {(field) => <Input {...field} type="time" name="startTime" defaultValue={ceremony?.startTime} />}
            </FormField>
            <FormField label={t("endTime")}>
              {(field) => <Input {...field} type="time" name="endTime" defaultValue={ceremony?.endTime} />}
            </FormField>
          </div>
          <FormField label={t("closesOn")} hint={t("closesOnHint")}>
            {(field) => <Input {...field} type="date" name="closesOn" defaultValue={ceremony?.closesOn} />}
          </FormField>
          <FormField label={t("quota")} error={error("invalid_quota", "quota_too_small")}>
            {(field) => (
              <Input {...field} name="quota" inputMode="numeric" maxLength={4} defaultValue={ceremony?.quota ?? 200} />
            )}
          </FormField>
        </>
      )}
    </GraduationDialog>
  );
}

export function DeleteCeremonyDialog({ ceremonyId, graduates }: { ceremonyId: string; graduates: number }) {
  const t = useTranslations("graduation.ceremony.delete");
  return (
    <GraduationDialog
      label={t("button")}
      title={t("title")}
      body={t("body", { count: graduates })}
      variant="outline"
      save={() => deleteCeremony(ceremonyId)}
    />
  );
}

export function SeatDialog({ ceremonyId, seat }: { ceremonyId: string; seat?: Seat }) {
  const t = useTranslations("graduation.ceremony");
  return (
    <GraduationDialog
      label={t(seat ? "change" : "register")}
      submit={t(seat ? "saveChange" : "register")}
      title={t(seat ? "change" : "register")}
      body={t(seat ? "changeBody" : "registerBody")}
      variant={seat ? "outline" : "default"}
      fieldCodes={["toga_required", "invalid_guests"]}
      save={(form) => registerCeremony({ ...Object.fromEntries(form), ceremonyId })}
    >
      {(error) => (
        <>
          <FormField label={t("toga")} error={error("toga_required")}>
            {(field) => (
              <Select {...field} name="toga" defaultValue={seat?.toga ?? "M"}>
                {TOGA_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={t("guests")} hint={t("guestsHint", { max: MAX_GUESTS })} error={error("invalid_guests")}>
            {(field) => (
              <Select {...field} name="guests" defaultValue={String(seat?.guests ?? MAX_GUESTS)}>
                {Array.from({ length: MAX_GUESTS + 1 }, (_, count) => (
                  <option key={count} value={count}>
                    {t("guestCount", { count })}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </>
      )}
    </GraduationDialog>
  );
}

export function CancelSeatDialog({ ceremonyId }: { ceremonyId: string }) {
  const t = useTranslations("graduation.ceremony");
  return (
    <GraduationDialog
      label={t("cancel")}
      title={t("cancel")}
      body={t("cancelBody")}
      variant="outline"
      save={() => cancelSeat(ceremonyId)}
    />
  );
}

// Tracer study ---------------------------------------------------------------------------------------

export function TracerDialog() {
  const t = useTranslations("graduation.tracer");
  const [occupation, setOccupation] = useState<Occupation>("working");
  return (
    <GraduationDialog
      label={t("fill")}
      submit={t("send")}
      title={t("title")}
      body={t("body")}
      save={(form) => submitTracer(Object.fromEntries(form))}
    >
      {() => (
        <>
          <FormField label={t("occupation")}>
            {(field) => (
              <Select
                {...field}
                name="occupation"
                value={occupation}
                onChange={({ target }) => setOccupation(OCCUPATIONS.find((value) => value === target.value)!)}
              >
                {OCCUPATIONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`occupations.${value}`)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          {hasWork(occupation) ? (
            <>
              <FormField label={t("waiting")}>
                {(field) => (
                  <Select {...field} name="waiting" defaultValue={WAITING_TIMES[0]}>
                    {WAITING_TIMES.map((value) => (
                      <option key={value} value={value}>
                        {t(`waits.${value}`)}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
              <ScaleField
                name="relevance"
                label={t("relevance")}
                lowest={t("relevanceLowest")}
                highest={t("relevanceHighest")}
              />
            </>
          ) : null}
          <ScaleField
            name="preparation"
            label={t("preparation")}
            lowest={t("preparationLowest")}
            highest={t("preparationHighest")}
          />
        </>
      )}
    </GraduationDialog>
  );
}
