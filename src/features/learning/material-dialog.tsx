"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { closeWithPage, useSaving } from "@/components/use-saving";

import { saveMaterial } from "./actions";
import { FileField } from "./file-field";
import { FormFooter } from "./form-footer";
import type { Material } from "./queries";
import { materialSchema, toLearningError, type LearningError, type MaterialInput } from "./schemas";
import { uploadFile } from "./use-upload";

export type SessionOption = { id: string; label: string };
type Props = {
  classId: string;
  sessions: readonly SessionOption[];
  defaultSessionId: string;
  material?: Material;
  /** An assistant prepares, and the lecturer publishes. */
  isDraftOnly?: boolean;
};

export function MaterialDialog(props: Props) {
  const t = useTranslations("learning");
  const [isOpen, setIsOpen] = useState(false);
  const { material } = props;
  const title = material ? t("materials.edit", { title: material.title }) : t("materials.add");

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {material ? (
          <Button variant="outline" size="icon" aria-label={title}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button className="self-start">
            <Plus aria-hidden />
            {title}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent closeLabel={t("form.close")}>
        <DialogTitle className="[overflow-wrap:anywhere]">{title}</DialogTitle>
        <MaterialForm {...props} onSaved={() => closeWithPage(() => setIsOpen(false))} />
      </DialogContent>
    </Dialog>
  );
}

function MaterialForm({
  classId,
  sessions,
  defaultSessionId,
  material,
  isDraftOnly,
  onSaved,
}: Props & { onSaved: () => void }) {
  const t = useTranslations("learning");
  const errors = useTranslations("errors.learning");
  const { isSaving, onSubmit } = useSaving();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<LearningError>();
  const {
    register,
    control,
    setValue,
    setError,
    handleSubmit,
    formState: { errors: found },
  } = useForm<MaterialInput>({
    resolver: zodResolver(materialSchema),
    defaultValues: {
      materialId: material?.id ?? null,
      sessionId: material?.sessionId ?? defaultSessionId,
      title: material?.title ?? "",
      source: material?.url ? "link" : "file",
      url: material?.url ?? "",
      isPublished: isDraftOnly ? false : (material?.isPublished ?? true),
    },
  });
  const source = useWatch({ control, name: "source" });
  const text = (field: keyof MaterialInput | "root") => {
    const message = found[field]?.message;
    return message ? errors(toLearningError(message)) : null;
  };

  const submit = handleSubmit(async (values) => {
    setFileError(undefined);
    let uploadId: string | null = null;
    if (values.source === "file" && file) {
      const sent = await uploadFile(file, "materials", classId);
      if (!sent.ok) return setFileError(sent.code);
      uploadId = sent.uploadId;
    } else if (values.source === "file" && (!material || material.url)) {
      return setFileError("file_required");
    }
    const result = await saveMaterial({ ...values, uploadId });
    if (result.ok) return onSaved();
    if (result.code === "file_type" || result.code === "upload_missing") return setFileError(result.code);
    setError("root", { message: result.code });
  });

  return (
    <form onSubmit={onSubmit(submit)} noValidate className="flex flex-col gap-4">
      <FormField label={t("materials.session")} error={text("sessionId")}>
        {(field) => (
          <Select {...field} {...register("sessionId")}>
            {sessions.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FormField label={t("materials.title")} error={text("title")}>
        {(field) => <Input {...field} {...register("title")} />}
      </FormField>
      <SegmentedControl
        label={t("materials.source")}
        options={(["file", "link"] as const).map((value) => ({ value, label: t(`materials.${value}`) }))}
        value={source}
        onChange={(value) => setValue("source", value)}
      />
      {source === "file" ? (
        <FileField
          label={t("form.file")}
          hint={material && !material.url ? t("form.keepFile") : undefined}
          error={fileError ? errors(fileError) : null}
          onChange={setFile}
        />
      ) : (
        <FormField label={t("materials.url")} hint={t("materials.urlHint")} error={text("url")}>
          {(field) => <Input type="url" inputMode="url" {...field} {...register("url")} />}
        </FormField>
      )}
      {isDraftOnly ? (
        <p className="text-sm text-muted-foreground">{t("materials.draftOnly")}</p>
      ) : (
        <CheckboxField label={t("materials.publish")} hint={t("materials.publishHint")} {...register("isPublished")} />
      )}
      <FormFooter error={text("root")} submit={material ? t("form.save") : t("materials.add")} isBusy={isSaving} />
    </form>
  );
}
