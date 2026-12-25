"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { ActionDialog } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { correctedGrade } from "@/lib/academic/appeals";
import type { ScoreParts } from "@/lib/academic/grades";
import { parseScore } from "@/lib/academic/score";

import { answerAppeal, appealGrade, confirmAppeal, requestService, reviewRequest, withdrawRequest } from "./actions";
import type { ServiceError } from "./errors";
import { isIntroduction, type RequestKind } from "./kinds";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const TEXT_CODES = ["reason_required", "note_required", "too_long"] as const satisfies readonly ServiceError[];

/** A letter that introduces the student also asks who it is for, starting from an address that is already known. */
export function RequestDialog({
  kind,
  address,
}: {
  kind: RequestKind;
  address: { recipient: string; city: string } | undefined;
}) {
  const t = useTranslations(`services.${kind}`);
  const shared = useTranslations("services");
  const errors = useTranslations("errors.services");
  return (
    <ActionDialog<ServiceError>
      label={t("ask")}
      title={t("ask")}
      body={t("who")}
      errorText={errors}
      fieldCodes={[...TEXT_CODES, "recipient_required"]}
      save={(form) =>
        requestService({
          kind,
          reason: text(form, "reason"),
          recipient: text(form, "recipient"),
          city: text(form, "city"),
        })
      }
    >
      {(error) => (
        <>
          {isIntroduction(kind) ? (
            <>
              <FormField label={shared("recipient")} hint={shared("recipientHint")} error={error("recipient_required")}>
                {(field) => (
                  <Input
                    {...field}
                    name="recipient"
                    maxLength={200}
                    autoComplete="off"
                    defaultValue={address?.recipient}
                  />
                )}
              </FormField>
              <FormField label={shared("recipientCity")}>
                {(field) => (
                  <Input {...field} name="city" maxLength={200} autoComplete="off" defaultValue={address?.city} />
                )}
              </FormField>
            </>
          ) : null}
          <FormField label={t("reason")} hint={t("reasonHint")} error={error(...TEXT_CODES)}>
            {(field) => <Textarea {...field} name="reason" maxLength={1000} />}
          </FormField>
        </>
      )}
    </ActionDialog>
  );
}

export function WithdrawDialog({ requestId, name }: { requestId: string; name: string }) {
  const t = useTranslations("services");
  const errors = useTranslations("errors.services");
  return (
    <ActionDialog<ServiceError>
      label={t("withdraw")}
      name={t("withdrawOne", { name })}
      title={t("withdrawOne", { name })}
      body={t("withdrawBody")}
      variant="outline"
      errorText={errors}
      save={() => withdrawRequest(requestId)}
    />
  );
}

type ReviewProps = {
  requestId: string;
  kind: RequestKind;
  student: string;
  isAdmin: boolean;
  isApproved: boolean;
};

/** A no needs a note for the student. A yes from the admin to cuti needs the reason that Status Kuliah shows. */
export function ReviewDialog({ requestId, kind, student, isAdmin, isApproved }: ReviewProps) {
  const t = useTranslations("services.review");
  const errors = useTranslations("errors.services");
  const label = t(isApproved ? "approve" : "reject");
  const isStatusReason = isApproved && isAdmin && kind === "study_leave";
  const hasNote = !isApproved || kind === "study_leave";
  return (
    <ActionDialog<ServiceError>
      label={label}
      name={t(isApproved ? "approveOne" : "rejectOne", { name: student })}
      title={t(isApproved ? "approveOne" : "rejectOne", { name: student })}
      body={
        !isApproved
          ? undefined
          : kind !== "study_leave"
            ? t("letterBody")
            : t(isAdmin ? "leaveBody" : "leaveAdvisorBody")
      }
      variant={isApproved ? "default" : "outline"}
      errorText={errors}
      fieldCodes={hasNote ? TEXT_CODES : []}
      save={(form) => reviewRequest({ requestId, isApproved, note: hasNote ? text(form, "note") : "" })}
    >
      {(error) =>
        hasNote ? (
          <FormField
            label={t(isStatusReason ? "statusReason" : isApproved ? "adminNote" : "studentNote")}
            hint={isStatusReason ? t("statusReasonHint") : isApproved ? t("optional") : undefined}
            error={error(...TEXT_CODES)}
          >
            {(field) => (
              <Textarea
                {...field}
                name="note"
                maxLength={300}
                defaultValue={isStatusReason ? t("statusReasonDefault") : ""}
              />
            )}
          </FormField>
        ) : null
      }
    </ActionDialog>
  );
}

export function AppealDialog({ classId, course, letter }: { classId: string; course: string; letter: string }) {
  const t = useTranslations("services.appeal");
  const errors = useTranslations("errors.services");
  return (
    <ActionDialog<ServiceError>
      label={t("ask")}
      name={t("askOne", { course })}
      title={t("askOne", { course })}
      body={t("askBody", { letter })}
      variant="outline"
      errorText={errors}
      fieldCodes={TEXT_CODES}
      save={(form) => appealGrade({ classId, reason: text(form, "reason") })}
    >
      {(error) => (
        <FormField label={t("reason")} hint={t("reasonHint")} error={error(...TEXT_CODES)}>
          {(field) => <Textarea {...field} name="reason" maxLength={1000} />}
        </FormField>
      )}
    </ActionDialog>
  );
}

export function KeepGradeDialog({ appealId, student }: { appealId: string; student: string }) {
  const t = useTranslations("services.appeal");
  const errors = useTranslations("errors.services");
  return (
    <ActionDialog<ServiceError>
      label={t("keep")}
      name={t("keepOne", { name: student })}
      title={t("keepOne", { name: student })}
      variant="outline"
      errorText={errors}
      fieldCodes={TEXT_CODES}
      save={(form) => answerAppeal({ appealId, note: text(form, "note"), scores: null })}
    >
      {(error) => (
        <FormField label={t("explain")} hint={t("explainHint")} error={error(...TEXT_CODES)}>
          {(field) => <Textarea {...field} name="note" maxLength={1000} />}
        </FormField>
      )}
    </ActionDialog>
  );
}

type CorrectionProps = {
  appealId: string;
  student: string;
  scores: ScoreParts<number>;
  letter: string;
  weights: ScoreParts<number>;
  isUasBlocked: boolean;
};

export function CorrectionDialog({ appealId, student, ...grade }: CorrectionProps) {
  const t = useTranslations("services.appeal");
  const errors = useTranslations("errors.services");
  return (
    <ActionDialog<ServiceError>
      label={t("correct")}
      name={t("correctOne", { name: student })}
      title={t("correctOne", { name: student })}
      body={t("correctBody")}
      submit={t("sendCorrection")}
      errorText={errors}
      fieldCodes={[...TEXT_CODES, "invalid_score", "nothing_changed"]}
      save={(form) =>
        answerAppeal({
          appealId,
          note: text(form, "note"),
          scores: { assignment: text(form, "assignment"), uts: text(form, "uts"), uas: text(form, "uas") },
        })
      }
    >
      {(error) => (
        <>
          <ScoreFields {...grade} error={error("invalid_score", "nothing_changed")} />
          <FormField label={t("explain")} hint={t("explainHint")} error={error(...TEXT_CODES)}>
            {(field) => <Textarea {...field} name="note" maxLength={1000} />}
          </FormField>
        </>
      )}
    </ActionDialog>
  );
}

const PARTS = ["assignment", "uts", "uas"] as const;
type ScoreProps = Omit<CorrectionProps, "appealId" | "student"> & { error: string | null };

/** The three parts, and the final grade they would give while typing. */
function ScoreFields({ scores, letter, weights, isUasBlocked, error }: ScoreProps) {
  const t = useTranslations("services.appeal");
  const book = useTranslations("grades.book");
  const format = useFormatter();
  const [typed, setTyped] = useState<ScoreParts<string>>(() => ({
    assignment: format.number(scores.assignment),
    uts: format.number(scores.uts),
    uas: format.number(scores.uas),
  }));
  const result = correctedGrade(
    { assignment: parseScore(typed.assignment), uts: parseScore(typed.uts), uas: parseScore(typed.uas) },
    weights,
  );
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">{t("scores")}</legend>
      <div className="grid grid-cols-3 gap-3">
        {PARTS.map((part) => (
          <FormField key={part} label={book(part)} hint={`${weights[part]}%`}>
            {(field) => (
              <Input
                {...field}
                name={part}
                inputMode="decimal"
                value={typed[part]}
                readOnly={part === "uas" && isUasBlocked}
                aria-invalid={Boolean(error)}
                onChange={(event) => setTyped({ ...typed, [part]: event.target.value })}
                className="text-right tabular-nums read-only:text-muted-foreground"
              />
            )}
          </FormField>
        ))}
      </div>
      {isUasBlocked ? <p className="text-sm text-muted-foreground">{t("uasBlocked")}</p> : null}
      <p className="text-sm text-destructive empty:hidden">{error}</p>
      <p role="status" className="flex justify-between gap-4 border-t pt-3 font-bold tabular-nums">
        <span>{book("final")}</span>
        <span>
          {result
            ? result.letter === letter
              ? t("result", { letter, score: format.number(result.final) })
              : t("change", { before: letter, after: result.letter, score: format.number(result.final) })
            : book("unknown")}
        </span>
      </p>
    </fieldset>
  );
}

export function ConfirmDialog(props: { appealId: string; student: string; isConfirmed: boolean; change: string }) {
  const { appealId, student, isConfirmed, change } = props;
  const t = useTranslations("services.appeal");
  const review = useTranslations("services.review");
  const errors = useTranslations("errors.services");
  return (
    <ActionDialog<ServiceError>
      label={t(isConfirmed ? "confirm" : "refuse")}
      name={t(isConfirmed ? "confirmOne" : "refuseOne", { name: student })}
      title={t(isConfirmed ? "confirmOne" : "refuseOne", { name: student })}
      body={isConfirmed ? t("confirmBody", { change }) : t("refuseBody")}
      variant={isConfirmed ? "default" : "outline"}
      errorText={errors}
      fieldCodes={TEXT_CODES}
      save={(form) => confirmAppeal({ appealId, isConfirmed, note: text(form, "note") })}
    >
      {(error) => (
        <FormField
          label={review("studentNote")}
          hint={isConfirmed ? review("optional") : undefined}
          error={error(...TEXT_CODES)}
        >
          {(field) => <Textarea {...field} name="note" maxLength={1000} />}
        </FormField>
      )}
    </ActionDialog>
  );
}
