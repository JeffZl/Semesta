"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSaving } from "@/components/use-saving";
import { toLearningError } from "@/features/learning/schemas";
import {
  LONGEST_DESCRIPTION,
  LONGEST_LINE,
  LONGEST_TOPIC,
  missingForPublishing,
  toLines,
} from "@/lib/academic/syllabus";

import { saveSyllabus } from "./actions";
import { syllabusSchema, type SyllabusInput } from "./schemas";

type Props = { values: SyllabusInput; doneHref: string };

/** The whole RPS in one form. It may be saved unfinished, but not published. */
export function SyllabusForm({ values, doneHref }: Props) {
  const t = useTranslations("syllabus");
  const learning = useTranslations("learning");
  const errors = useTranslations("errors.learning");
  const router = useRouter();
  const { isSaving, onSubmit } = useSaving();
  const {
    register,
    setError,
    handleSubmit,
    getValues,
    formState: { errors: found, isDirty },
  } = useForm<SyllabusInput>({ resolver: zodResolver(syllabusSchema), defaultValues: values });

  // It is a long form, so closing the tab by accident should not lose it.
  useEffect(() => {
    if (!isDirty || isSaving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, isSaving]);

  const text = (message: string | undefined) => (message ? errors(toLearningError(message)) : null);
  const save = handleSubmit(async (input) => {
    const result = await saveSyllabus(input);
    if (result.ok) return router.push(doneHref);
    setError("root", { message: result.code });
  });
  const missing = () => {
    const { description, outcomes, lectures } = getValues();
    const { topics, ...rest } = missingForPublishing({ description, outcomes: toLines(outcomes), lectures });
    return [
      rest.description ? t("description") : null,
      rest.outcomes ? t("outcomes") : null,
      topics.length > 0 ? t("missingTopics", { sessions: topics.join(", ") }) : null,
    ].filter((item) => item !== null);
  };
  const isIncomplete = found.isPublished?.message === "syllabus_incomplete";

  return (
    <form noValidate onSubmit={onSubmit(save)} className="flex flex-col gap-8">
      <div className="flex max-w-200 flex-col gap-6">
        <FormField label={t("description")} hint={t("descriptionHint")} error={text(found.description?.message)}>
          {(field) => (
            <Textarea maxLength={LONGEST_DESCRIPTION} className="min-h-32" {...field} {...register("description")} />
          )}
        </FormField>
        <FormField label={t("outcomes")} hint={t("outcomesHint")} error={text(found.outcomes?.message)}>
          {(field) => <Textarea className="min-h-32" {...field} {...register("outcomes")} />}
        </FormField>
        <FormField label={t("readings")} hint={t("readingsHint")} error={text(found.readings?.message)}>
          {(field) => <Textarea className="min-h-32" {...field} {...register("readings")} />}
        </FormField>
      </div>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-bold">{t("plan")}</h2>
          <p className="text-sm text-muted-foreground">{t("planHint")}</p>
        </div>
        <ol className="divide-y rounded-md border bg-surface">
          {values.lectures.map(({ number }, index) => {
            const problems = found.lectures?.[index];
            return (
              <li key={number}>
                <fieldset className="grid gap-4 p-4 md:grid-cols-2 lg:grid-cols-3">
                  <legend className="sr-only">{learning("session", { number })}</legend>
                  <p aria-hidden className="font-medium tabular-nums md:col-span-2 lg:col-span-3">
                    {learning("session", { number })}
                  </p>
                  <FormField label={t("topic")} className="md:max-lg:col-span-2" error={text(problems?.topic?.message)}>
                    {(field) => <Input maxLength={LONGEST_TOPIC} {...field} {...register(`lectures.${index}.topic`)} />}
                  </FormField>
                  <FormField label={t("goal")} error={text(problems?.goal?.message)}>
                    {(field) => (
                      <Textarea maxLength={LONGEST_LINE} {...field} {...register(`lectures.${index}.goal`)} />
                    )}
                  </FormField>
                  <FormField label={t("activity")} error={text(problems?.activity?.message)}>
                    {(field) => (
                      <Textarea maxLength={LONGEST_LINE} {...field} {...register(`lectures.${index}.activity`)} />
                    )}
                  </FormField>
                </fieldset>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 -mx-4 flex flex-col gap-2 border-t bg-surface px-4 py-2 md:bottom-0 md:-mx-8 md:flex-row md:items-center md:justify-between md:gap-6 md:px-8">
        <div className="min-w-0">
          <CheckboxField label={t("publish")} {...register("isPublished")} />
          <p role="alert" className="text-sm text-destructive empty:hidden">
            {isIncomplete ? t("incomplete", { missing: missing().join(", ") }) : text(found.root?.message)}
          </p>
        </div>
        <Button type="submit" disabled={isSaving} className="shrink-0">
          {isSaving ? learning("form.saving") : t("save")}
        </Button>
      </div>
    </form>
  );
}
