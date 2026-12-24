"use client";

import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { PERIODS, type Period } from "@/lib/demo/periods";
import { cn } from "@/lib/utils";

import { generateDemo, resetDemo } from "./actions";
import type { DemoError } from "./errors";

type Job = "generate" | "reset";

/** Owner only. Both buttons replace all demo data, so both ask first. */
export function ReplaceDataForm({ currentPeriod }: { currentPeriod: Period }) {
  const t = useTranslations("demoPanel");
  const errors = useTranslations("errors.demo");
  const name = useId();
  const [period, setPeriod] = useState<Period>(currentPeriod);
  const [job, setJob] = useState<Job>();
  const [message, setMessage] = useState<{ done: Job } | { error: DemoError }>();
  const [isPending, startTransition] = useTransition();

  const run = (next: Job) => {
    setJob(next);
    setMessage(undefined);
    startTransition(async () => {
      const result = next === "generate" ? await generateDemo(period) : await resetDemo();
      setMessage(result.ok ? { done: next } : { error: result.code });
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <fieldset disabled={isPending} className="min-w-0">
        <legend className="mb-2 text-sm font-medium">{t("period")}</legend>
        <div className="grid gap-2 md:grid-cols-2">
          {PERIODS.map((value) => (
            <label
              key={value}
              className={cn(
                "relative flex min-h-11 cursor-pointer gap-3 rounded-md border bg-surface p-3",
                "has-checked:border-primary has-checked:ring-1 has-checked:ring-primary",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              )}
            >
              <input
                type="radio"
                name={name}
                value={value}
                checked={period === value}
                onChange={() => setPeriod(value)}
                className="mt-1 size-4 shrink-0 accent-primary outline-none"
              />
              <span className="flex flex-col">
                <span className="font-medium">{t(`periods.${value}.name`)}</span>
                <span className="text-sm text-muted-foreground">{t(`periods.${value}.hint`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-3 md:flex-row">
        {(["generate", "reset"] as const).map((action) => (
          <AlertDialog key={action}>
            <AlertDialogTrigger asChild>
              <Button variant={action === "generate" ? "default" : "outline"} disabled={isPending}>
                {isPending && job === action ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
                {t(`${action}.button`)}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogTitle>{t(`${action}.title`)}</AlertDialogTitle>
              <AlertDialogDescription>
                {t(`${action}.body`, {
                  period: t(`periods.${action === "generate" ? period : currentPeriod}.name`),
                })}
              </AlertDialogDescription>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
                <AlertDialogAction onClick={() => run(action)}>{t(`${action}.button`)}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ))}
      </div>

      <p role="status" className="text-sm empty:hidden">
        {isPending ? t("working") : message && "done" in message ? t(`${message.done}.done`) : null}
      </p>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {message && "error" in message ? errors(message.error) : null}
      </p>
    </div>
  );
}
