"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ActionDialog } from "@/components/action-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

import { linkParent, unlinkParent } from "./actions";
import { RELATIONSHIPS, type ParentError } from "./errors";

type Person = { id: string; name: string };
type Props = { students: readonly (Person & { nim: string })[]; parents: readonly Person[] };

/** Links a student to a parent who is already here, or to a new one. */
export function LinkDialog({ students, parents }: Props) {
  const t = useTranslations("parents.admin");
  const relationship = useTranslations("parents.relationships");
  const errors = useTranslations("errors.parents");
  const [parentId, setParentId] = useState("");
  return (
    <ActionDialog<ParentError>
      label={t("link")}
      title={t("link")}
      errorText={errors}
      fieldCodes={["student_required", "relationship_required", "parent_required", "name_required", "already_linked"]}
      save={async (form) => {
        const text = (name: string) => String(form.get(name) ?? "");
        const result = await linkParent({
          studentId: text("student"),
          relationship: text("relationship"),
          parentId: text("parent"),
          fullName: text("fullName"),
        });
        if (result.ok) setParentId("");
        return result;
      }}
    >
      {(error) => (
        <>
          <FormField label={t("student")} error={error("student_required")}>
            {(field) => (
              <Select {...field} name="student" defaultValue="">
                <option value="">{t("choose")}</option>
                {students.map(({ id, name, nim }) => (
                  <option key={id} value={id}>
                    {t("studentOption", { name, nim })}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={t("relationship")} error={error("relationship_required")}>
            {(field) => (
              <Select {...field} name="relationship" defaultValue="">
                <option value="">{t("choose")}</option>
                {RELATIONSHIPS.map((value) => (
                  <option key={value} value={value}>
                    {relationship(value)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={t("parent")} error={error("parent_required", "already_linked")}>
            {(field) => (
              <Select {...field} name="parent" value={parentId} onChange={(event) => setParentId(event.target.value)}>
                <option value="">{t("newParent")}</option>
                {parents.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          {parentId === "" ? (
            <FormField label={t("name")} hint={t("nameHint")} error={error("name_required")}>
              {(field) => <Input {...field} name="fullName" maxLength={200} autoComplete="off" />}
            </FormField>
          ) : null}
        </>
      )}
    </ActionDialog>
  );
}

export function UnlinkDialog({ link }: { link: { id: string; parent: string; student: string } }) {
  const t = useTranslations("parents.admin");
  const errors = useTranslations("errors.parents");
  const { id, parent, student } = link;
  return (
    <ActionDialog<ParentError>
      label={t("unlink")}
      name={t("unlinkOne", { parent, student })}
      title={t("unlinkOne", { parent, student })}
      body={t("unlinkBody")}
      variant="outline"
      errorText={errors}
      save={() => unlinkParent(id)}
    />
  );
}
