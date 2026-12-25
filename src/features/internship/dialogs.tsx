"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FileField } from "@/features/learning/file-field";
import { uploadFile } from "@/features/learning/use-upload";
import { LecturerSelect } from "@/features/thesis/forms";
import type { LecturerOption } from "@/features/thesis/queries";
import { gradeFor } from "@/lib/academic/grades";
import { FIELD_WEIGHT, internshipScore, SUPERVISOR_WEIGHT } from "@/lib/academic/internship";
import { parseScore } from "@/lib/academic/score";

import { approvePlace, gradeInternship, reviewEntries, saveEntry, saveReport, submitPlace } from "./actions";
import { toInternshipError, type InternshipError, type InternshipResult } from "./errors";
import { InternshipDialog } from "./internship-dialog";
import type { Internship, LogbookEntry } from "./queries";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const PLACE_CODES: readonly InternshipError[] = [
  "place_required",
  "location_required",
  "plan_required",
  "mentor_required",
  "invalid_dates",
];

type PlaceProps = {
  enrollmentId: string;
  /** To send a place again, with what was written before. */
  current?: Pick<Internship, "place" | "location" | "plan" | "mentor" | "startsOn" | "endsOn">;
};

/** Where the student wants to go, what they will do there, and who looks after them. */
export function PlaceForm({ enrollmentId, current }: PlaceProps) {
  const t = useTranslations("internship.placeForm");
  const errors = useTranslations("errors.internship");
  const [error, setError] = useState<InternshipError>();
  const [isPending, startTransition] = useTransition();
  const fieldError = (code: InternshipError) => (error === code ? errors(code) : null);

  return (
    <form
      noValidate
      className="flex max-w-160 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          const result = await submitPlace({
            enrollmentId,
            place: text(form, "place"),
            location: text(form, "location"),
            plan: text(form, "plan"),
            mentor: text(form, "mentor"),
            startsOn: text(form, "startsOn"),
            endsOn: text(form, "endsOn"),
          });
          setError(result.ok ? undefined : result.code);
        });
      }}
    >
      <FormField label={t("place")} hint={t("placeHint")} error={fieldError("place_required")}>
        {(field) => <Input {...field} name="place" maxLength={200} defaultValue={current?.place} />}
      </FormField>
      <FormField label={t("location")} hint={t("locationHint")} error={fieldError("location_required")}>
        {(field) => <Input {...field} name="location" maxLength={200} defaultValue={current?.location} />}
      </FormField>
      <FormField label={t("plan")} hint={t("planHint")} error={fieldError("plan_required")}>
        {(field) => <Textarea {...field} name="plan" rows={4} maxLength={2000} defaultValue={current?.plan} />}
      </FormField>
      <FormField label={t("mentor")} hint={t("mentorHint")} error={fieldError("mentor_required")}>
        {(field) => <Input {...field} name="mentor" maxLength={100} defaultValue={current?.mentor} />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("startsOn")} error={fieldError("invalid_dates")}>
          {(field) => <Input {...field} type="date" name="startsOn" defaultValue={current?.startsOn} />}
        </FormField>
        <FormField label={t("endsOn")}>
          {(field) => <Input {...field} type="date" name="endsOn" defaultValue={current?.endsOn} />}
        </FormField>
      </div>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error && !PLACE_CODES.includes(error) ? errors(error) : null}
      </p>
      <Button type="submit" className="self-start" disabled={isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}

export function ApproveDialog({
  internshipId,
  lecturers,
}: {
  internshipId: string;
  lecturers: readonly LecturerOption[];
}) {
  const t = useTranslations("internship.approve");
  return (
    <InternshipDialog
      label={t("label")}
      title={t("label")}
      body={t("body")}
      fieldCodes={["supervisor_required"]}
      save={(form) => approvePlace({ internshipId, supervisorId: text(form, "supervisor") })}
    >
      {(error) => (
        <LecturerSelect
          label={t("supervisor")}
          name="supervisor"
          empty={t("choose")}
          lecturers={lecturers}
          error={error("supervisor_required")}
        />
      )}
    </InternshipDialog>
  );
}

type EntryProps = {
  internshipId: string;
  /** The days that can be written about: from the first day until today or the last day. */
  from: string;
  until: string;
  /** To change an entry that is not confirmed yet. */
  entry?: Pick<LogbookEntry, "id" | "workedOn" | "activity">;
  entryName?: string;
};

export function EntryDialog({ internshipId, from, until, entry, entryName }: EntryProps) {
  const t = useTranslations("internship.entryForm");
  return (
    <InternshipDialog
      label={t(entry ? "change" : "add")}
      title={entryName ?? t("add")}
      name={entryName}
      submit={t("save")}
      variant={entry ? "outline" : "default"}
      fieldCodes={["invalid_date", "entry_exists", "activity_required"]}
      save={(form) =>
        saveEntry({
          internshipId,
          entryId: entry?.id ?? null,
          workedOn: text(form, "workedOn"),
          activity: text(form, "activity"),
        })
      }
    >
      {(error) => (
        <>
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
          <FormField label={t("activity")} hint={t("activityHint")} error={error("activity_required")}>
            {(field) => (
              <Textarea {...field} name="activity" rows={5} maxLength={2000} defaultValue={entry?.activity} />
            )}
          </FormField>
        </>
      )}
    </InternshipDialog>
  );
}

type ConfirmProps = { internshipId: string; entryIds: readonly string[]; label: string; name?: string; body?: string };

/** Confirms one day, or every day that waits. A note is optional. */
export function ConfirmEntriesDialog({ internshipId, entryIds, label, name, body }: ConfirmProps) {
  const t = useTranslations("internship");
  return (
    <InternshipDialog
      label={label}
      title={name ?? label}
      name={name}
      body={body}
      fieldCodes={["note_required"]}
      save={(form) => reviewEntries({ internshipId, entryIds, isConfirmed: true, note: text(form, "note") })}
    >
      {(error) => (
        <FormField label={t("noteForStudent")} hint={t("optional")} error={error("note_required")}>
          {(field) => <Textarea {...field} name="note" maxLength={1000} />}
        </FormField>
      )}
    </InternshipDialog>
  );
}

const FILE_CODES: readonly InternshipError[] = [
  "file_required",
  "file_type",
  "pdf_only",
  "file_size",
  "upload_failed",
  "upload_missing",
  "upload_limit",
];

export function ReportDialog({ internshipId, hasReport }: { internshipId: string; hasReport: boolean }) {
  const t = useTranslations("internship.report");
  const [file, setFile] = useState<File | null>(null);
  const label = t(hasReport ? "replace" : "add");

  const save = async (): Promise<InternshipResult> => {
    if (!file) return { ok: false, code: "file_required" };
    if (!file.name.toLowerCase().endsWith(".pdf")) return { ok: false, code: "pdf_only" };
    const sent = await uploadFile(file, "internships", internshipId);
    if (!sent.ok) return { ok: false, code: toInternshipError(sent.code) };
    return saveReport({ internshipId, uploadId: sent.uploadId });
  };

  return (
    <InternshipDialog label={label} title={label} fieldCodes={FILE_CODES} save={save}>
      {(error) => (
        <FileField label={t("file")} types={t("hint")} accept=".pdf" error={error(...FILE_CODES)} onChange={setFile} />
      )}
    </InternshipDialog>
  );
}

/** Both scores, and the grade they give while typing. It is published at once. */
export function GradeDialog({ internshipId, mentor }: { internshipId: string; mentor: string }) {
  const t = useTranslations("internship.grade");
  return (
    <InternshipDialog
      label={t("label")}
      title={t("label")}
      body={t("body")}
      fieldCodes={["invalid_score"]}
      save={(form) =>
        gradeInternship({ internshipId, field: text(form, "field"), supervisor: text(form, "supervisor") })
      }
    >
      {(error) => <GradeFields mentor={mentor} error={error("invalid_score")} />}
    </InternshipDialog>
  );
}

function GradeFields({ mentor, error }: { mentor: string; error: string | null }) {
  const t = useTranslations("internship.grade");
  const format = useFormatter();
  const [typed, setTyped] = useState({ field: "", supervisor: "" });
  const field = parseScore(typed.field);
  const supervisor = parseScore(typed.supervisor);
  const total = typeof field === "number" && typeof supervisor === "number" ? internshipScore(field, supervisor) : null;
  const hints = {
    field: t("fieldHint", { name: mentor, percent: FIELD_WEIGHT }),
    supervisor: t("supervisorHint", { percent: SUPERVISOR_WEIGHT }),
  };
  return (
    <>
      {(["field", "supervisor"] as const).map((part) => (
        <FormField key={part} label={t(part)} hint={hints[part]}>
          {(control) => (
            <Input
              {...control}
              name={part}
              inputMode="decimal"
              value={typed[part]}
              aria-invalid={Boolean(error)}
              onChange={(event) => setTyped({ ...typed, [part]: event.target.value })}
              className="tabular-nums"
            />
          )}
        </FormField>
      ))}
      <p className="text-sm text-destructive empty:hidden">{error}</p>
      <p role="status" className="flex justify-between gap-4 border-t pt-3 font-bold tabular-nums">
        <span>{t("final")}</span>
        <span>
          {total === null ? t("unknown") : t("result", { letter: gradeFor(total).letter, score: format.number(total) })}
        </span>
      </p>
    </>
  );
}
