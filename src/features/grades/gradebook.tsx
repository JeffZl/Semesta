"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Person } from "@/components/avatar";
import { DataTable, type Column } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FULL_DATE } from "@/i18n/formats";
import { finalScore, gradeFor, type ScoreParts } from "@/lib/academic/grades";
import { parseScore } from "@/lib/academic/score";

import { saveScores } from "./actions";
import type { GradeError } from "./errors";
import type { BookRow } from "./queries";
import { PublishButton, ReopenButton } from "./publish-buttons";
import { WeightsDialog } from "./weights-dialog";

const PARTS = ["assignment", "uts", "uas"] as const;
type Part = (typeof PARTS)[number];
type Typed = Record<Part, string>;

type Props = {
  role: "lecturer" | "admin";
  classId: string;
  rows: readonly BookRow[];
  weights: ScoreParts<number>;
  publishedAt: string | null;
  /** The UAS has not taken place yet. */
  isEarly: boolean;
};

/** The scores of the whole class. The final score and letter follow while typing. */
export function Gradebook({ role, classId, rows, weights, publishedAt, isEarly }: Props) {
  const t = useTranslations("grades.book");
  const errors = useTranslations("errors.grades");
  const format = useFormatter();
  const [changes, setChanges] = useState<Record<string, Partial<Typed>>>({});
  const [error, setError] = useState<GradeError>();
  const [isSaved, setIsSaved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const textOf = (value: number | null) =>
    value === null ? "" : format.number(value, { maximumFractionDigits: 2, useGrouping: false });
  const canEdit = role === "lecturer" && !publishedAt;

  const typedOf = (row: BookRow): Typed => ({
    assignment: changes[row.studentId]?.assignment ?? textOf(row.scores.assignment),
    uts: changes[row.studentId]?.uts ?? textOf(row.scores.uts),
    // Without the right to sit the UAS its score is 0, whatever was entered before.
    uas: row.isBlocked ? "0" : (changes[row.studentId]?.uas ?? textOf(row.scores.uas)),
  });
  const book = rows.map((row) => {
    const typed = typedOf(row);
    const parsed = { assignment: parseScore(typed.assignment), uts: parseScore(typed.uts), uas: parseScore(typed.uas) };
    const scores = { assignment: parsed.assignment ?? null, uts: parsed.uts ?? null, uas: parsed.uas ?? null };
    return {
      ...row,
      typed,
      scores,
      saved: row.scores,
      invalid: PARTS.filter((part) => parsed[part] === undefined),
      final: finalScore(scores, weights),
    };
  });
  type Row = (typeof book)[number];
  const isChanged = (row: Row) =>
    PARTS.some((part) => !(part === "uas" && row.isBlocked) && row.scores[part] !== row.saved[part]) ||
    row.invalid.length > 0;
  const changed = book.filter(isChanged);

  const change = (studentId: string, part: Part, value: string) => {
    setIsSaved(false);
    setError(undefined);
    setChanges((all) => ({ ...all, [studentId]: { ...all[studentId], [part]: value } }));
  };
  const fill = () => {
    setIsSaved(false);
    setChanges((all) =>
      Object.fromEntries(
        rows.map(({ studentId, suggestion }) => [
          studentId,
          suggestion === null ? (all[studentId] ?? {}) : { ...all[studentId], assignment: textOf(suggestion) },
        ]),
      ),
    );
  };
  const save = () => {
    if (book.some(({ invalid }) => invalid.length > 0)) return setError("invalid_score");
    startTransition(async () => {
      const result = await saveScores({
        classId,
        rows: changed.map(({ studentId, scores }) => ({ student_id: studentId, ...scores })),
      });
      if (!result.ok) return setError(result.code);
      setError(undefined);
      setChanges({});
      setIsSaved(true);
    });
  };

  const partColumn = (part: Part): Column<Row> => ({
    key: part,
    label: t(part),
    isNumber: true,
    cell: (row) => {
      if (part === "uas" && row.isBlocked) {
        return <span className="text-sm text-absent">{t("blocked", { absences: row.absences })}</span>;
      }
      if (!canEdit) return row.saved[part] === null ? null : format.number(row.saved[part]);
      const isInvalid = row.invalid.includes(part);
      return (
        <Input
          inputMode="decimal"
          autoComplete="off"
          aria-label={t("scoreOf", { part: t(part), name: row.name })}
          aria-invalid={isInvalid}
          value={row.typed[part]}
          onChange={(event) => change(row.studentId, part, event.target.value)}
          className="ml-auto w-20 text-right tabular-nums lg:w-24"
        />
      );
    },
  });
  const columns: Column<Row>[] = [
    {
      key: "student",
      label: t("student"),
      isTitle: true,
      cell: ({ name, nim }) => <Person name={name} detail={nim} />,
    },
    ...PARTS.map(partColumn),
    {
      key: "final",
      label: t("final"),
      isNumber: true,
      cell: ({ final }) =>
        final === null ? (
          <span className="text-muted-foreground">{t("unknown")}</span>
        ) : (
          <span className="inline-flex gap-3">
            {format.number(final)}
            <span className="w-6 text-left font-bold">{gradeFor(final).letter}</span>
          </span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <p>
          {publishedAt
            ? t("publishedOn", { date: format.dateTime(new Date(publishedAt), FULL_DATE) })
            : t("notPublished")}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-muted-foreground tabular-nums">{t("weights", weights)}</p>
          {canEdit ? <WeightsDialog classId={classId} weights={weights} /> : null}
          {role === "admin" && publishedAt ? <ReopenButton classId={classId} /> : null}
        </div>
      </div>
      {canEdit ? (
        <div className="flex flex-col gap-2">
          <Button variant="outline" className="self-start" onClick={fill}>
            {t("fill")}
          </Button>
          <p className="max-w-[70ch] text-sm text-muted-foreground">{t("fillHint")}</p>
        </div>
      ) : null}
      <DataTable label={t("title")} rows={book} rowKey={({ studentId }) => studentId} columns={columns} />
      {canEdit ? (
        <div className="flex flex-col gap-3">
          <p role="alert" className="text-sm text-destructive empty:hidden">
            {error ? errors(error) : null}
          </p>
          <p role="status" className="text-sm text-muted-foreground empty:hidden">
            {changed.length > 0 ? t("unsaved") : isSaved ? t("saved") : null}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" disabled={isPending || changed.length === 0} onClick={save}>
              {t(isPending ? "saving" : "save")}
            </Button>
            <PublishButton classId={classId} isDisabled={isPending || changed.length > 0} isEarly={isEarly} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
