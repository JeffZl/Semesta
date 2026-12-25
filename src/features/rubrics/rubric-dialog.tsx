"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { ActionDialog } from "@/components/action-dialog";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { LearningError } from "@/features/learning/schemas";
import { FEWEST_CRITERIA, MOST_CRITERIA, RUBRIC_TOTAL, type Criterion } from "@/lib/academic/rubric";
import { cn } from "@/lib/utils";

import { saveRubric } from "./actions";

type Row = { key: number; title: string; description: string; points: string };
/** The rows travel with the form in one hidden field. */
const FIELD = "criteria";

export function RubricDialog({ assignmentId, rubric }: { assignmentId: string; rubric: readonly Criterion[] }) {
  const t = useTranslations("rubric");
  const errors = useTranslations("errors.learning");
  const label = t(rubric.length === 0 ? "create" : "edit");
  return (
    <ActionDialog<LearningError>
      label={label}
      title={label}
      body={t("dialogHint")}
      submit={t("save")}
      variant="outline"
      errorText={(code) => errors(code)}
      save={(form) => saveRubric(assignmentId, JSON.parse(String(form.get(FIELD))))}
    >
      {() => <Criteria rubric={rubric} />}
    </ActionDialog>
  );
}

const pointsOf = ({ points }: Row) => (/^\d{1,3}$/.test(points.trim()) ? Number(points) : 0);

/** The dialog removes this when it closes, so it always starts with the saved rubric. */
function Criteria({ rubric }: { rubric: readonly Criterion[] }) {
  const t = useTranslations("rubric");
  const [rows, setRows] = useState<Row[]>(() => {
    const saved = rubric.map(({ title, description, points }) => ({ title, description, points: String(points) }));
    const start = saved.length > 0 ? saved : ["50", "50"].map((points) => ({ title: "", description: "", points }));
    return start.map((row, key) => ({ key, ...row }));
  });
  const total = rows.reduce((sum, row) => sum + pointsOf(row), 0);
  const set = (key: number, part: Partial<Row>) =>
    setRows(rows.map((row) => (row.key === key ? { ...row, ...part } : row)));

  return (
    <div className="flex flex-col gap-4">
      <input
        type="hidden"
        name={FIELD}
        value={JSON.stringify(rows.map(({ title, description, points }) => ({ title, description, points })))}
      />
      <ol className="flex flex-col gap-4">
        {rows.map((row, index) => (
          <li key={row.key} className="border-t pt-4">
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">{t("criterion", { number: index + 1 })}</legend>
              <div className="flex items-center justify-between gap-4">
                <p aria-hidden className="font-medium tabular-nums">
                  {t("criterion", { number: index + 1 })}
                </p>
                {rows.length > FEWEST_CRITERIA ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t("removeCriterion", { number: index + 1 })}
                    onClick={() => setRows(rows.filter(({ key }) => key !== row.key))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                ) : null}
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
                <FormField label={t("name")}>
                  {(field) => (
                    <Input
                      maxLength={100}
                      value={row.title}
                      onChange={(event) => set(row.key, { title: event.target.value })}
                      {...field}
                    />
                  )}
                </FormField>
                <FormField label={t("pointsLabel")}>
                  {(field) => (
                    <Input
                      inputMode="numeric"
                      maxLength={3}
                      className="text-right tabular-nums"
                      value={row.points}
                      onChange={(event) => set(row.key, { points: event.target.value })}
                      {...field}
                    />
                  )}
                </FormField>
              </div>
              <FormField label={t("description")}>
                {(field) => (
                  <Textarea
                    maxLength={500}
                    value={row.description}
                    onChange={(event) => set(row.key, { description: event.target.value })}
                    {...field}
                  />
                )}
              </FormField>
            </fieldset>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        {rows.length < MOST_CRITERIA ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const left = Math.max(0, RUBRIC_TOTAL - total);
              const key = Math.max(...rows.map((row) => row.key)) + 1;
              setRows([...rows, { key, title: "", description: "", points: left > 0 ? String(left) : "" }]);
            }}
          >
            <Plus aria-hidden />
            {t("add")}
          </Button>
        ) : null}
        <p role="status" className={cn("font-bold tabular-nums", total !== RUBRIC_TOTAL && "text-destructive")}>
          {t("sum", { points: total, max: RUBRIC_TOTAL })}
        </p>
      </div>
    </div>
  );
}
