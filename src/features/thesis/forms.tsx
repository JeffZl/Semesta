"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FileField } from "@/features/learning/file-field";
import { uploadFile } from "@/features/learning/use-upload";
import type { DefenseResult } from "@/lib/academic/thesis";

import {
  approveTitle,
  decideDefense,
  saveDefenseScore,
  saveFinalFile,
  saveMeeting,
  scheduleDefense,
  submitTitle,
} from "./actions";
import { toThesisError, type ThesisError, type ThesisResult } from "./errors";
import type { LecturerOption, Meeting } from "./queries";
import { ThesisDialog } from "./thesis-dialog";

const FILE_CODES: readonly ThesisError[] = [
  "file_required",
  "file_type",
  "pdf_only",
  "file_size",
  "upload_failed",
  "upload_missing",
  "upload_limit",
];
const textOf = (form: FormData, name: string) => String(form.get(name) ?? "");

export function LecturerSelect({
  label,
  name,
  lecturers,
  value = "",
  empty,
  error,
  hint,
}: {
  label: string;
  name: string;
  lecturers: readonly LecturerOption[];
  value?: string;
  empty: string;
  error?: string | null;
  hint?: string;
}) {
  return (
    <FormField label={label} hint={hint} error={error}>
      {(field) => (
        <Select {...field} name={name} defaultValue={value}>
          <option value="">{empty}</option>
          {lecturers.map((lecturer) => (
            <option key={lecturer.id} value={lecturer.id}>
              {lecturer.name}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
}

type TitleProps = { lecturers: readonly LecturerOption[]; title?: string; abstract?: string };

/** Title, abstract, and the supervisor the student would like. Also for sending a returned title again. */
export function TitleForm({ lecturers, title = "", abstract = "" }: TitleProps) {
  const t = useTranslations("thesis.titleForm");
  const errors = useTranslations("errors.thesis");
  const [error, setError] = useState<ThesisError>();
  const [isPending, startTransition] = useTransition();
  const fieldError = (code: ThesisError) => (error === code ? errors(code) : null);
  const isFieldError = error && ["title_required", "abstract_required", "supervisor_required"].includes(error);

  return (
    <form
      noValidate
      className="flex max-w-160 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(async () => {
          const result = await submitTitle({
            title: textOf(form, "title"),
            abstract: textOf(form, "abstract"),
            supervisorId: textOf(form, "supervisor"),
          });
          setError(result.ok ? undefined : result.code);
        });
      }}
    >
      <FormField label={t("title")} error={fieldError("title_required")}>
        {(field) => <Input {...field} name="title" maxLength={300} defaultValue={title} />}
      </FormField>
      <FormField label={t("abstract")} hint={t("abstractHint")} error={fieldError("abstract_required")}>
        {(field) => <Textarea {...field} name="abstract" rows={6} maxLength={5000} defaultValue={abstract} />}
      </FormField>
      <LecturerSelect
        label={t("supervisor")}
        hint={t("supervisorHint")}
        name="supervisor"
        empty={t("choose")}
        lecturers={lecturers}
        error={fieldError("supervisor_required")}
      />
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error && !isFieldError ? errors(error) : null}
      </p>
      <Button type="submit" className="self-start" disabled={isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}

type ApproveProps = { thesisId: string; lecturers: readonly LecturerOption[]; preferred: string };

export function ApproveTitleDialog({ thesisId, lecturers, preferred }: ApproveProps) {
  const t = useTranslations("thesis.approveTitle");
  return (
    <ThesisDialog
      label={t("label")}
      title={t("label")}
      body={t("body", { name: preferred })}
      fieldCodes={["supervisor_required"]}
      save={(form) =>
        approveTitle({
          thesisId,
          supervisorIds: [textOf(form, "first"), textOf(form, "second")].filter((id, index) => index === 0 || id),
        })
      }
    >
      {(error) => (
        <>
          <LecturerSelect
            label={t("first")}
            name="first"
            empty={t("choose")}
            lecturers={lecturers}
            value={lecturers.find(({ name }) => name === preferred)?.id}
            error={error("supervisor_required")}
          />
          <LecturerSelect label={t("second")} name="second" empty={t("none")} lecturers={lecturers} />
        </>
      )}
    </ThesisDialog>
  );
}

type MeetingProps = {
  thesisId: string;
  supervisors: readonly LecturerOption[];
  today: string;
  /** To change a meeting that is not confirmed yet. */
  meeting?: Pick<Meeting, "id" | "supervisorId" | "metOn" | "notes" | "hasFile">;
  meetingName?: string;
};

export function MeetingDialog({ thesisId, supervisors, today, meeting, meetingName }: MeetingProps) {
  const t = useTranslations("thesis.meetingForm");
  const form = useTranslations("learning.form");
  const [file, setFile] = useState<File | null>(null);

  const save = async (values: FormData): Promise<ThesisResult> => {
    let uploadId: string | null = null;
    if (file) {
      const sent = await uploadFile(file, "theses", thesisId);
      if (!sent.ok) return { ok: false, code: toThesisError(sent.code) };
      uploadId = sent.uploadId;
    }
    const result = await saveMeeting({
      thesisId,
      logId: meeting?.id ?? null,
      supervisorId: supervisors.length === 1 ? supervisors[0]!.id : textOf(values, "supervisor"),
      metOn: textOf(values, "metOn"),
      notes: textOf(values, "notes"),
      uploadId,
    });
    if (result.ok) setFile(null);
    return result;
  };

  return (
    <ThesisDialog
      label={t(meeting ? "change" : "add")}
      submit={t(meeting ? "save" : "add")}
      title={t(meeting ? "change" : "add")}
      name={meetingName}
      variant={meeting ? "outline" : "default"}
      fieldCodes={["supervisor_required", "invalid_date", "meeting_exists", "notes_required", ...FILE_CODES]}
      save={save}
    >
      {(error) => (
        <>
          {supervisors.length > 1 ? (
            <LecturerSelect
              label={t("supervisor")}
              name="supervisor"
              empty={t("choose")}
              lecturers={supervisors}
              value={meeting?.supervisorId}
              error={error("supervisor_required")}
            />
          ) : null}
          <FormField label={t("date")} error={error("invalid_date", "meeting_exists")}>
            {(field) => (
              <Input {...field} type="date" name="metOn" max={today} defaultValue={meeting?.metOn ?? today} />
            )}
          </FormField>
          <FormField label={t("notes")} hint={t("notesHint")} error={error("notes_required")}>
            {(field) => <Textarea {...field} name="notes" rows={4} maxLength={2000} defaultValue={meeting?.notes} />}
          </FormField>
          <FileField
            label={t("file")}
            hint={meeting?.hasFile ? form("keepFile") : undefined}
            error={error(...FILE_CODES)}
            onChange={setFile}
          />
        </>
      )}
    </ThesisDialog>
  );
}

export function FinalFileDialog({ thesisId, hasFile }: { thesisId: string; hasFile: boolean }) {
  const t = useTranslations("thesis.finalFile");
  const [file, setFile] = useState<File | null>(null);

  const save = async (): Promise<ThesisResult> => {
    if (!file) return { ok: false, code: "file_required" };
    if (!file.name.toLowerCase().endsWith(".pdf")) return { ok: false, code: "pdf_only" };
    const sent = await uploadFile(file, "theses", thesisId);
    if (!sent.ok) return { ok: false, code: toThesisError(sent.code) };
    return saveFinalFile({ thesisId, uploadId: sent.uploadId });
  };

  return (
    <ThesisDialog
      label={t(hasFile ? "replace" : "add")}
      title={t(hasFile ? "replace" : "add")}
      variant={hasFile ? "outline" : "default"}
      fieldCodes={FILE_CODES}
      save={save}
    >
      {(error) => (
        <FileField label={t("file")} types={t("hint")} accept=".pdf" error={error(...FILE_CODES)} onChange={setFile} />
      )}
    </ThesisDialog>
  );
}

type ScheduleProps = {
  thesisId: string;
  /** Everyone except the supervisors. */
  lecturers: readonly LecturerOption[];
  supervisors: readonly LecturerOption[];
  /** The plan so far, to give it a new time. */
  current?: {
    date: string;
    startTime: string;
    endTime: string;
    room: string | null;
    meetingUrl: string | null;
    examinerIds: readonly string[];
  };
};

const MODES = ["onsite", "online"] as const;

export function ScheduleDialog({ thesisId, lecturers, supervisors, current }: ScheduleProps) {
  const t = useTranslations("thesis.scheduleForm");
  const [mode, setMode] = useState<(typeof MODES)[number]>(current?.meetingUrl ? "online" : "onsite");

  const save = async (form: FormData) => {
    const result = await scheduleDefense({
      thesisId,
      date: textOf(form, "date"),
      startTime: textOf(form, "startTime"),
      endTime: textOf(form, "endTime"),
      mode,
      room: textOf(form, "room"),
      meetingUrl: textOf(form, "meetingUrl"),
      examinerIds: [textOf(form, "first"), textOf(form, "second")],
    });
    if (result.ok || !result.lecturerId) return result;
    const busy = [...lecturers, ...supervisors].find(({ id }) => id === result.lecturerId);
    return busy ? { ...result, message: t("busy", { name: busy.name }) } : result;
  };

  return (
    <ThesisDialog
      label={t(current ? "change" : "add")}
      title={t(current ? "change" : "add")}
      variant={current ? "outline" : "default"}
      fieldCodes={[
        "invalid_time",
        "lecturer_busy",
        "student_busy",
        "room_required",
        "room_busy",
        "meeting_url_required",
        "examiners_required",
        "examiner_is_supervisor",
      ]}
      save={save}
    >
      {(error) => (
        <>
          <FormField label={t("date")} error={error("invalid_time", "lecturer_busy", "student_busy")}>
            {(field) => <Input {...field} type="date" name="date" defaultValue={current?.date} />}
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label={t("startTime")}>
              {(field) => (
                <Input {...field} type="time" name="startTime" defaultValue={current?.startTime ?? "10:00"} />
              )}
            </FormField>
            <FormField label={t("endTime")}>
              {(field) => <Input {...field} type="time" name="endTime" defaultValue={current?.endTime ?? "11:30"} />}
            </FormField>
          </div>
          <SegmentedControl
            label={t("mode")}
            options={MODES.map((value) => ({ value, label: t(value) }))}
            value={mode}
            onChange={setMode}
          />
          {mode === "onsite" ? (
            <FormField label={t("room")} error={error("room_required", "room_busy")}>
              {(field) => <Input {...field} name="room" maxLength={100} defaultValue={current?.room ?? ""} />}
            </FormField>
          ) : (
            <FormField label={t("meetingUrl")} hint={t("meetingUrlHint")} error={error("meeting_url_required")}>
              {(field) => (
                <Input
                  {...field}
                  type="url"
                  inputMode="url"
                  name="meetingUrl"
                  maxLength={500}
                  defaultValue={current?.meetingUrl ?? ""}
                />
              )}
            </FormField>
          )}
          <LecturerSelect
            label={t("firstExaminer")}
            name="first"
            empty={t("choose")}
            lecturers={lecturers}
            value={current?.examinerIds[0]}
            error={error("examiners_required", "examiner_is_supervisor")}
          />
          <LecturerSelect
            label={t("secondExaminer")}
            hint={t("examinerHint")}
            name="second"
            empty={t("choose")}
            lecturers={lecturers}
            value={current?.examinerIds[1]}
          />
        </>
      )}
    </ThesisDialog>
  );
}

export function ScoreDialog({ defenseId, score }: { defenseId: string; score: number | null }) {
  const t = useTranslations("thesis.scoreForm");
  return (
    <ThesisDialog
      label={t(score === null ? "add" : "change")}
      title={t(score === null ? "add" : "change")}
      body={t("body")}
      variant={score === null ? "default" : "outline"}
      fieldCodes={["invalid_score"]}
      save={(form) => saveDefenseScore({ defenseId, score: textOf(form, "score") })}
    >
      {(error) => (
        <FormField label={t("score")} hint={t("hint")} error={error("invalid_score")}>
          {(field) => <Input {...field} name="score" inputMode="decimal" defaultValue={score ?? ""} />}
        </FormField>
      )}
    </ThesisDialog>
  );
}

type DecideProps = { defenseId: string; total: string; results: readonly DefenseResult[] };

/** The panel's decision. Below C there is only one. */
export function DecideDialog({ defenseId, total, results }: DecideProps) {
  const t = useTranslations("thesis.decideForm");
  const [result, setResult] = useState<DefenseResult>(results[0]!);
  return (
    <ThesisDialog
      label={t("label")}
      title={t("label")}
      body={t(results.length === 1 ? "failedBody" : "body", { total })}
      fieldCodes={["note_required"]}
      save={(form) => decideDefense({ defenseId, result, notes: textOf(form, "notes") })}
    >
      {(error) => (
        <>
          {results.length > 1 ? (
            <SegmentedControl
              label={t("result")}
              options={results.map((value) => ({ value, label: t(`results.${value}`) }))}
              value={result}
              onChange={setResult}
            />
          ) : null}
          {result === "revisions" ? (
            <FormField label={t("notes")} hint={t("notesHint")} error={error("note_required")}>
              {(field) => <Textarea {...field} name="notes" rows={4} maxLength={2000} />}
            </FormField>
          ) : null}
        </>
      )}
    </ThesisDialog>
  );
}
