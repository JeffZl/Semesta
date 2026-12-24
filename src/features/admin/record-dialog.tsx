"use client";

import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useForm, type FieldErrors } from "react-hook-form";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { closeWithPage, useSaving } from "@/components/use-saving";

import { activateSemester, deleteRecord, saveRecord } from "./actions";
import type { Field, FieldName } from "./fields";
import { SCHEMAS, toAdminError, type AdminError, type Entity, type FormValues } from "./schemas";

const HALF_WIDTH = new Set<Field["type"]>(["date", "time", "number"]);

type Props = { entity: Entity; id?: string; name?: string; fields: readonly Field[]; values: FormValues };

/** "Tambah" without an ID, and "Ubah" with one. The same form serves both. */
export function RecordDialog({ entity, id, name, fields, values }: Props) {
  const t = useTranslations("admin");
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {id ? (
          <Button variant="outline" size="icon" aria-label={t("editOne", { name: name ?? "" })}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden />
            {t(`add.${entity}`)}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent closeLabel={t("close")}>
        <DialogTitle>{id ? t("editOne", { name: name ?? "" }) : t(`add.${entity}`)}</DialogTitle>
        <RecordForm
          entity={entity}
          id={id}
          fields={fields}
          values={values}
          onSaved={() => closeWithPage(() => setIsOpen(false))}
        />
      </DialogContent>
    </Dialog>
  );
}

function RecordForm({ entity, id, fields, values, onSaved }: Omit<Props, "name"> & { onSaved: () => void }) {
  const t = useTranslations("admin");
  const labels = useTranslations("admin.fields");
  const hints = useTranslations("admin.hints");
  const { isSaving, onSubmit } = useSaving();
  const errors = useTranslations("errors.admin");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors: fieldErrors },
  } = useForm<FormValues>({
    defaultValues: values,
    // The server checks the same schema again, and gets the text exactly as typed.
    resolver: (input) => {
      const result = SCHEMAS[entity].safeParse(input);
      if (result.success) return { values: input, errors: {} };
      const found: FieldErrors<FormValues> = {};
      for (const issue of result.error.issues) {
        found[String(issue.path[0])] ??= { type: "custom", message: issue.message };
      }
      return { values: {}, errors: found };
    },
  });

  const submit = handleSubmit(async (input) => {
    const result = await saveRecord(entity, id ?? null, input);
    if (result.ok) return onSaved();
    const isKnownField = fields.some((field) => field.name === result.field);
    setError(isKnownField && result.field ? result.field : "root", { message: result.code });
  });
  const message = (field: FieldName) => {
    const code = fieldErrors[field]?.message;
    return code ? errors(toAdminError(code)) : null;
  };

  return (
    <form onSubmit={onSubmit(submit)} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        {fields.map((field) => (
          <FormField
            key={field.name}
            label={labels(field.name)}
            hint={field.hint ? hints(field.hint) : undefined}
            error={message(field.name)}
            className={HALF_WIDTH.has(field.type) || field.isHalf ? undefined : "col-span-2"}
          >
            {(control) =>
              field.type === "select" ? (
                <Select {...control} {...register(field.name)}>
                  <option value="">{t(field.isOptional ? "none" : "choose")}</option>
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  type={field.type === "number" ? "text" : field.type}
                  inputMode={field.type === "number" ? "numeric" : undefined}
                  autoComplete="off"
                  lang={field.lang}
                  {...control}
                  {...register(field.name)}
                />
              )
            }
          </FormField>
        ))}
      </div>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {fieldErrors.root?.message ? errors(toAdminError(fieldErrors.root.message)) : null}
      </p>
      <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            {t("cancel")}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isSaving}>
          {isSaving ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
          {id ? t("save") : t(`add.${entity}`)}
        </Button>
      </div>
    </form>
  );
}

type ConfirmProps = {
  trigger: React.ReactNode;
  title: string;
  body: string;
  action: string;
  isDestructive?: boolean;
  run: () => Promise<{ ok: true } | { ok: false; code: AdminError }>;
};

/** Asks first, and keeps the question open when the answer cannot be carried out. */
function ConfirmButton({ trigger, title, body, action, isDestructive = false, run }: ConfirmProps) {
  const t = useTranslations("admin");
  const errors = useTranslations("errors.admin");
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<AdminError>();
  const [isPending, startTransition] = useTransition();

  const confirm = () =>
    startTransition(async () => {
      const result = await run();
      if (result.ok) closeWithPage(() => setIsOpen(false));
      else setError(result.code);
    });

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
      }}
    >
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{body}</AlertDialogDescription>
        <p role="alert" className="text-sm text-destructive empty:hidden">
          {error ? errors(error) : null}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <Button variant={isDestructive ? "destructive" : "default"} disabled={isPending} onClick={confirm}>
            {action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DeleteButton({ entity, id, name }: { entity: Entity; id: string; name: string }) {
  const t = useTranslations("admin");
  return (
    <ConfirmButton
      trigger={
        <Button variant="outline" size="icon" aria-label={t("deleteOne", { name })}>
          <Trash2 aria-hidden />
        </Button>
      }
      title={t("deleteTitle", { name })}
      body={t("deleteBody")}
      action={t("delete")}
      isDestructive
      run={() => deleteRecord(entity, id)}
    />
  );
}

export function ActivateButton({ id, name }: { id: string; name: string }) {
  const t = useTranslations("admin.activate");
  return (
    <ConfirmButton
      trigger={<Button variant="outline">{t("button")}</Button>}
      title={t("title", { name })}
      body={t("body")}
      action={t("button")}
      run={() => activateSemester(id)}
    />
  );
}
