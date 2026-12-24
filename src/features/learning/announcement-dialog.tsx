"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { closeWithPage, useSaving } from "@/components/use-saving";

import { postAnnouncement } from "./actions";
import { FormFooter } from "./form-footer";
import { announcementSchema, toLearningError, type AnnouncementInput } from "./schemas";

type Option = { id: string; label: string };
/** Lecturers write to one class. Admins also choose who it is for. */
type Props = { classId: string } | { classId?: undefined; programs: readonly Option[]; classes: readonly Option[] };

export function AnnouncementDialog(props: Props) {
  const t = useTranslations("learning");
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="self-start">
          <Plus aria-hidden />
          {t("announcements.add")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t("form.close")}>
        <DialogTitle>{t("announcements.add")}</DialogTitle>
        <AnnouncementForm {...props} onSaved={() => closeWithPage(() => setIsOpen(false))} />
      </DialogContent>
    </Dialog>
  );
}

function AnnouncementForm({ onSaved, ...props }: Props & { onSaved: () => void }) {
  const t = useTranslations("learning.announcements");
  const errors = useTranslations("errors.learning");
  const { isSaving, onSubmit } = useSaving();
  const {
    register,
    control,
    setError,
    setValue,
    handleSubmit,
    formState: { errors: found },
  } = useForm<AnnouncementInput>({
    resolver: zodResolver(announcementSchema),
    defaultValues: {
      scope: props.classId ? "class" : "all",
      targetId: props.classId ?? "",
      title: "",
      body: "",
    },
  });
  const scope = useWatch({ control, name: "scope" });
  const text = (field: keyof AnnouncementInput | "root") => {
    const message = found[field]?.message;
    return message ? errors(toLearningError(message)) : null;
  };
  const submit = handleSubmit(async (values) => {
    const result = await postAnnouncement(values);
    if (result.ok) return onSaved();
    setError("root", { message: result.code });
  });
  const targets =
    props.classId !== undefined ? [] : scope === "program" ? props.programs : scope === "class" ? props.classes : [];

  return (
    <form onSubmit={onSubmit(submit)} noValidate className="flex flex-col gap-4">
      {props.classId ? null : (
        <FormField label={t("for")}>
          {(field) => (
            <Select {...field} {...register("scope", { onChange: () => setValue("targetId", "") })}>
              {(["all", "program", "class"] as const).map((value) => (
                <option key={value} value={value}>
                  {t(`scope.${value}`)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      )}
      {!props.classId && scope !== "all" ? (
        <FormField label={t(scope)} error={text("targetId")}>
          {(field) => (
            <Select {...field} {...register("targetId")}>
              <option value="" />
              {targets.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      ) : null}
      <FormField label={t("title")} error={text("title")}>
        {(field) => <Input {...field} {...register("title")} />}
      </FormField>
      <FormField label={t("body")} hint={t("notifyHint")} error={text("body")}>
        {(field) => <Textarea className="min-h-32" {...field} {...register("body")} />}
      </FormField>
      <FormFooter error={text("root")} submit={t("post")} isBusy={isSaving} />
    </form>
  );
}
