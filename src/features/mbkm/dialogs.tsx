"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { ActionDialog } from "@/components/action-dialog";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LecturerSelect } from "@/features/thesis/forms";
import type { LecturerOption } from "@/features/thesis/queries";
import { localized } from "@/i18n/localized";
import { gradeFor } from "@/lib/academic/grades";
import { MBKM_KINDS, MBKM_MAX_SKS } from "@/lib/academic/mbkm";
import { parseScore } from "@/lib/academic/score";
import { cn } from "@/lib/utils";

import { applyForMbkm, gradeMbkm, reviewMbkm, withdrawMbkm } from "./actions";
import type { MbkmError } from "./errors";
import type { Mbkm, MbkmCourse } from "./queries";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const FIELD_CODES: readonly MbkmError[] = ["kind_required", "place_required", "location_required", "plan_required"];

/** Where the student wants to go, and the courses this semester should replace. */
export function MbkmForm({ courses }: { courses: readonly MbkmCourse[] }) {
  const t = useTranslations("mbkm.form");
  const kinds = useTranslations("mbkm.kinds");
  const errors = useTranslations("errors.mbkm");
  const locale = useLocale();
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [error, setError] = useState<MbkmError>();
  const [isPending, startTransition] = useTransition();
  const total = courses.reduce((sum, { id, sks }) => sum + (chosen.includes(id) ? sks : 0), 0);
  const isOver = total > MBKM_MAX_SKS;
  const fieldError = (code: MbkmError) => (error === code ? errors(code) : null);

  return (
    <form
      noValidate
      className="flex max-w-160 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          const result = await applyForMbkm({
            kind: text(form, "kind"),
            place: text(form, "place"),
            location: text(form, "location"),
            plan: text(form, "plan"),
            courseIds: chosen,
          });
          setError(result.ok ? undefined : result.code);
        });
      }}
    >
      <FormField label={t("kind")} error={fieldError("kind_required")}>
        {(field) => (
          <Select {...field} name="kind" defaultValue="">
            <option value="" disabled>
              {t("pickKind")}
            </option>
            {MBKM_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {kinds(kind)}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FormField label={t("place")} hint={t("placeHint")} error={fieldError("place_required")}>
        {(field) => <Input {...field} name="place" maxLength={200} />}
      </FormField>
      <FormField label={t("location")} hint={t("locationHint")} error={fieldError("location_required")}>
        {(field) => <Input {...field} name="location" maxLength={200} />}
      </FormField>
      <FormField label={t("plan")} hint={t("planHint")} error={fieldError("plan_required")}>
        {(field) => <Textarea {...field} name="plan" rows={4} maxLength={2000} />}
      </FormField>
      <fieldset className="min-w-0">
        <legend className="text-sm font-medium">{t("courses")}</legend>
        <p className="text-sm text-muted-foreground">{t("coursesHint")}</p>
        {courses.map((course) => (
          <CheckboxField
            key={course.id}
            label={t("course", { code: course.code, course: localized(course.name, locale), sks: course.sks })}
            checked={chosen.includes(course.id)}
            onChange={(event) =>
              setChosen(event.target.checked ? [...chosen, course.id] : chosen.filter((id) => id !== course.id))
            }
          />
        ))}
        <p role="status" className={cn("font-bold tabular-nums", isOver && "text-destructive")}>
          {t("total", { total, limit: MBKM_MAX_SKS })}
        </p>
      </fieldset>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error && !FIELD_CODES.includes(error) ? errors(error) : null}
      </p>
      <Button type="submit" className="self-start" disabled={isPending || isOver}>
        {t("submit")}
      </Button>
    </form>
  );
}

export function WithdrawDialog({ mbkmId }: { mbkmId: string }) {
  const t = useTranslations("mbkm");
  const errors = useTranslations("errors.mbkm");
  return (
    <ActionDialog<MbkmError>
      label={t("withdraw")}
      title={t("withdraw")}
      body={t("withdrawBody")}
      variant="outline"
      errorText={errors}
      save={() => withdrawMbkm({ mbkmId })}
    />
  );
}

type ReviewProps = {
  mbkmId: string;
  student: string;
  isApproved: boolean;
  /** Only for an admin, who also chooses who looks after the student. */
  supervisors?: readonly LecturerOption[];
};

export function ReviewDialog({ mbkmId, student, isApproved, supervisors }: ReviewProps) {
  const t = useTranslations("mbkm.review");
  const errors = useTranslations("errors.mbkm");
  const title = t(isApproved ? "approveOne" : "rejectOne", { name: student });
  return (
    <ActionDialog<MbkmError>
      label={t(isApproved ? "approve" : "reject")}
      name={title}
      title={title}
      body={t(!isApproved ? "rejectBody" : supervisors ? "adminBody" : "advisorBody")}
      variant={isApproved ? "default" : "outline"}
      errorText={errors}
      fieldCodes={["note_required", "too_long", "supervisor_required"]}
      save={(form) =>
        reviewMbkm({ mbkmId, isApproved, note: text(form, "note"), supervisorId: text(form, "supervisor") })
      }
    >
      {(error) => (
        <>
          {isApproved && supervisors ? (
            <LecturerSelect
              label={t("supervisor")}
              hint={t("supervisorHint")}
              name="supervisor"
              empty={t("pickSupervisor")}
              lecturers={supervisors}
              error={error("supervisor_required")}
            />
          ) : null}
          <FormField
            label={t("note")}
            hint={isApproved ? t("optional") : undefined}
            error={error("note_required", "too_long")}
          >
            {(field) => <Textarea {...field} name="note" maxLength={1000} />}
          </FormField>
        </>
      )}
    </ActionDialog>
  );
}

/** One score for each course, with the letter it gives while typing. Published at once. */
export function GradeDialog({
  mbkmId,
  student,
  courses,
}: {
  mbkmId: string;
  student: string;
  courses: Mbkm["courses"];
}) {
  const t = useTranslations("mbkm.grade");
  const errors = useTranslations("errors.mbkm");
  return (
    <ActionDialog<MbkmError>
      label={t("label")}
      name={t("labelOne", { name: student })}
      title={t("labelOne", { name: student })}
      body={t("body")}
      errorText={errors}
      fieldCodes={["invalid_score"]}
      save={(form) =>
        gradeMbkm({ mbkmId, scores: Object.fromEntries(courses.map(({ id }) => [id, text(form, `score-${id}`)])) })
      }
    >
      {(error) => (
        <>
          {courses.map((course) => (
            <ScoreField key={course.id} course={course} isWrong={error("invalid_score") !== null} />
          ))}
          <p role="alert" className="text-sm text-destructive empty:hidden">
            {error("invalid_score")}
          </p>
        </>
      )}
    </ActionDialog>
  );
}

function ScoreField({ course, isWrong }: { course: Mbkm["courses"][number]; isWrong: boolean }) {
  const t = useTranslations("mbkm.grade");
  const locale = useLocale();
  const [typed, setTyped] = useState("");
  const score = parseScore(typed);
  return (
    <FormField
      label={t("course", { course: localized(course.name, locale), sks: course.sks })}
      hint={typeof score === "number" ? t("letter", { letter: gradeFor(score).letter }) : t("scale")}
    >
      {(field) => (
        <Input
          {...field}
          name={`score-${course.id}`}
          inputMode="decimal"
          value={typed}
          aria-invalid={isWrong && typeof score !== "number"}
          onChange={(event) => setTyped(event.target.value)}
          className="tabular-nums"
        />
      )}
    </FormField>
  );
}
