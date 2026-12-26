"use client";

import { useTranslations } from "next-intl";

import { ActionDialog, type ActionDialogProps } from "@/components/action-dialog";
import { CountAction } from "@/components/count-action";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import { deleteDay, deleteGroup, deleteNote, fillGroups, placeStudent, saveDay, saveGroup, saveNote } from "./actions";
import type { FirstYearError } from "./errors";
import type { CampusNote, MentorOption } from "./queries";
import type { NoteKind } from "./schemas";

/** The shared dialog with the error texts of this feature. */
function FirstYearDialog(props: Omit<ActionDialogProps<FirstYearError>, "errorText">) {
  const errors = useTranslations("errors.firstYear");
  return <ActionDialog<FirstYearError> {...props} errorText={errors} />;
}

/** A day as the form shows it, with the date and the hours in Jakarta. */
export type DayFields = {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  bring: string;
  wear: string;
};

export function DayDialog({ day }: { day?: DayFields }) {
  const t = useTranslations("firstYear.day");
  return (
    <FirstYearDialog
      label={t(day ? "edit" : "add")}
      submit={t(day ? "save" : "add")}
      title={t(day ? "edit" : "add")}
      body={t(day ? "editBody" : "addBody")}
      variant={day ? "outline" : "default"}
      fieldCodes={["title_required", "location_required", "invalid_dates", "too_long"]}
      save={(form) => saveDay({ ...Object.fromEntries(form), dayId: day?.id ?? null })}
    >
      {(error) => (
        <>
          <FormField label={t("title")} error={error("title_required")}>
            {(field) => <Input {...field} name="title" maxLength={200} defaultValue={day?.title} />}
          </FormField>
          <FormField label={t("date")} error={error("invalid_dates")}>
            {(field) => <Input {...field} type="date" name="date" defaultValue={day?.date} />}
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label={t("startTime")}>
              {(field) => <Input {...field} type="time" name="startTime" defaultValue={day?.startTime} />}
            </FormField>
            <FormField label={t("endTime")}>
              {(field) => <Input {...field} type="time" name="endTime" defaultValue={day?.endTime} />}
            </FormField>
          </div>
          <FormField label={t("location")} error={error("location_required")}>
            {(field) => <Input {...field} name="location" maxLength={200} defaultValue={day?.location} />}
          </FormField>
          <FormField label={t("bring")} hint={t("optional")} error={error("too_long")}>
            {(field) => <Textarea {...field} name="bring" rows={2} maxLength={1000} defaultValue={day?.bring} />}
          </FormField>
          <FormField label={t("wear")} hint={t("optional")}>
            {(field) => <Textarea {...field} name="wear" rows={2} maxLength={1000} defaultValue={day?.wear} />}
          </FormField>
        </>
      )}
    </FirstYearDialog>
  );
}

export function DeleteDayDialog({ dayId }: { dayId: string }) {
  const t = useTranslations("firstYear.day");
  return (
    <FirstYearDialog
      label={t("delete")}
      title={t("deleteTitle")}
      body={t("deleteBody")}
      variant="outline"
      save={() => deleteDay(dayId)}
    />
  );
}

type GroupProps = { mentors: readonly MentorOption[]; group?: { id: string; number: number; mentorId: string } };

/** A new gugus, or another kakak pendamping for one. */
export function GroupDialog({ mentors, group }: GroupProps) {
  const t = useTranslations("firstYear.groups");
  return (
    <FirstYearDialog
      label={t(group ? "changeMentor" : "add")}
      submit={t(group ? "saveMentor" : "add")}
      name={group ? t("changeMentorOf", { number: group.number }) : undefined}
      title={group ? t("changeMentorOf", { number: group.number }) : t("add")}
      body={t("mentorBody")}
      variant={group ? "outline" : "default"}
      fieldCodes={["mentor_required", "mentor_not_allowed", "mentor_taken"]}
      save={(form) => saveGroup({ mentorId: form.get("mentor"), groupId: group?.id ?? null })}
    >
      {(error) => (
        <FormField label={t("mentor")} error={error("mentor_required", "mentor_not_allowed", "mentor_taken")}>
          {(field) => (
            <Select {...field} name="mentor" defaultValue={group?.mentorId ?? ""}>
              <option value="" disabled>
                {t("pickMentor")}
              </option>
              {mentors.map(({ id, name, nim }) => (
                <option key={id} value={id}>
                  {t("mentorOption", { name, nim })}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      )}
    </FirstYearDialog>
  );
}

export function DeleteGroupDialog({ groupId, number }: { groupId: string; number: number }) {
  const t = useTranslations("firstYear.groups");
  return (
    <FirstYearDialog
      label={t("delete")}
      name={t("deleteOne", { number })}
      title={t("deleteOne", { number })}
      body={t("deleteBody")}
      variant="outline"
      save={() => deleteGroup(groupId)}
    />
  );
}

type PlaceProps = {
  student: { id: string; name: string };
  groups: readonly { id: string; number: number }[];
  current?: string;
};

export function PlaceDialog({ student, groups, current }: PlaceProps) {
  const t = useTranslations("firstYear.groups");
  const label = t(current ? "move" : "place");
  const title = t(current ? "moveOne" : "placeOne", { name: student.name });
  return (
    <FirstYearDialog
      label={label}
      name={title}
      title={title}
      variant="outline"
      fieldCodes={["group_required"]}
      save={(form) => placeStudent({ studentId: student.id, groupId: form.get("group") })}
    >
      {(error) => (
        <FormField label={t("group")} error={error("group_required")}>
          {(field) => (
            <Select {...field} name="group" defaultValue={current ?? ""}>
              <option value="" disabled>
                {t("pickGroup")}
              </option>
              {groups.map(({ id, number }) => (
                <option key={id} value={id}>
                  {t("name", { number })}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      )}
    </FirstYearDialog>
  );
}

export function FillGroupsButton() {
  const t = useTranslations("firstYear.groups");
  const errors = useTranslations("errors.firstYear");
  return (
    <CountAction<FirstYearError>
      label={t("fill")}
      hint={t("fillHint")}
      variant="outline"
      action={fillGroups}
      resultText={(count) => t("filled", { count })}
      errorText={errors}
    />
  );
}

export function NoteDialog({ kind, note }: { kind: NoteKind; note?: CampusNote }) {
  const t = useTranslations("firstYear.campus");
  return (
    <FirstYearDialog
      label={t(note ? "edit" : `${kind}.add`)}
      submit={t(note ? "save" : `${kind}.add`)}
      name={note ? t("editOne", { title: note.title }) : undefined}
      title={note ? t("editOne", { title: note.title }) : t(`${kind}.add`)}
      variant="outline"
      fieldCodes={["title_required", "body_required"]}
      save={(form) => saveNote({ ...Object.fromEntries(form), kind, noteId: note?.id ?? null })}
    >
      {(error) => (
        <>
          <FormField label={t(`${kind}.name`)} error={error("title_required")}>
            {(field) => <Input {...field} name="title" maxLength={200} defaultValue={note?.title} />}
          </FormField>
          <FormField label={t(`${kind}.body`)} error={error("body_required")}>
            {(field) => <Textarea {...field} name="body" rows={4} maxLength={2000} defaultValue={note?.body} />}
          </FormField>
        </>
      )}
    </FirstYearDialog>
  );
}

export function DeleteNoteDialog({ note }: { note: CampusNote }) {
  const t = useTranslations("firstYear.campus");
  return (
    <FirstYearDialog
      label={t("delete")}
      name={t("deleteOne", { title: note.title })}
      title={t("deleteOne", { title: note.title })}
      body={t("deleteBody")}
      variant="outline"
      save={() => deleteNote(note.id)}
    />
  );
}
