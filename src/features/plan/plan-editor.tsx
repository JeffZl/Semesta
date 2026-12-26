"use client";

import { X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { localized } from "@/i18n/localized";
import { GRADE_SCALE, type Letter } from "@/lib/academic/grades";
import { GRADUATION_SKS } from "@/lib/academic/graduation";
import {
  isOfferedIn,
  LAST_SEMESTER,
  plannableCourses,
  projectPlan,
  type PlanEntry,
  type PlannedSemester,
  type PlanProblem,
} from "@/lib/academic/planner";
import { academicYearLabel } from "@/lib/academic/semester";

import { savePlan } from "./actions";
import type { NamedCourse, Plan } from "./queries";
import type { PlanError } from "./schemas";

const TWO_DECIMALS = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

/** One semester under the other. Every change is saved, and everything is calculated again at once. */
export function PlanEditor({ plan, canEdit }: { plan: Plan; canEdit: boolean }) {
  const t = useTranslations("plan");
  const errors = useTranslations("errors.plan");
  const [entries, setEntries] = useState<readonly PlanEntry[]>(plan.entries);
  const [failure, setFailure] = useState<PlanError>();
  const [hasSaved, setHasSaved] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const { facts } = plan;
  const projection = projectPlan(entries, facts);
  const available = plannableCourses(entries, facts);
  const byId = new Map(facts.courses.map((course) => [course.id, course]));

  const change = (next: readonly PlanEntry[]) => {
    setEntries(next);
    setFailure(undefined);
    startSaving(async () => {
      const result = await savePlan(next);
      if (result.ok) setHasSaved(true);
      else setFailure(result.code);
    });
  };
  const update = (courseId: string, values: Partial<PlanEntry>) =>
    change(entries.map((entry) => (entry.courseId === courseId ? { ...entry, ...values } : entry)));

  if (!canEdit && entries.length === 0) return <p className="text-muted-foreground">{t("empty")}</p>;

  // One semester more than is shown, so a plan can always become longer.
  const lastShown = projection.semesters.at(-1)?.semester ?? facts.from;
  const targets = Array.from(
    { length: Math.max(0, Math.min(LAST_SEMESTER, lastShown + 1) - facts.from + 1) },
    (_, index) => facts.from + index,
  );

  return (
    <div className="flex flex-col gap-8">
      <Outcome plan={plan} projection={projection} byId={byId} />
      {canEdit ? (
        <div className="-my-4 flex flex-wrap justify-between gap-x-4 text-sm text-muted-foreground">
          <p className="max-w-[70ch]">{t("guessNote")}</p>
          <p role="status">{isSaving ? t("saving") : hasSaved && !failure ? t("saved") : null}</p>
          {failure ? (
            <p role="alert" className="w-full text-destructive">
              {errors(failure)}
            </p>
          ) : null}
        </div>
      ) : null}
      {projection.semesters.map((semester) => (
        <Semester
          key={semester.semester}
          semester={semester}
          entryYear={plan.entryYear}
          byId={byId}
          canEdit={canEdit}
          targets={targets}
          onUpdate={update}
          onRemove={(courseId) => change(entries.filter((entry) => entry.courseId !== courseId))}
        >
          {canEdit && !semester.isCurrent && available.length > 0 ? (
            <AddCourse
              semester={semester.semester}
              courses={available.map(({ id }) => byId.get(id)!)}
              onAdd={(courseId) => change([...entries, { courseId, semester: semester.semester, expected: null }])}
            />
          ) : null}
        </Semester>
      ))}
    </div>
  );
}

type Named = ReadonlyMap<string, NamedCourse>;

function Outcome({ plan, projection, byId }: { plan: Plan; projection: ReturnType<typeof projectPlan>; byId: Named }) {
  const t = useTranslations("plan");
  const format = useFormatter();
  const locale = useLocale();
  const gpa = (value: number | null) => (value === null ? t("noGrades") : format.number(value, TWO_DECIMALS));
  const facts = [
    ["sks", t("sksOf", { sks: projection.sks, need: GRADUATION_SKS })],
    ["ipkNow", gpa(plan.gpa)],
    ["ipk", gpa(projection.cumulativeGpa)],
  ] as const;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("result")}</h2>
      <div className="rounded-md border bg-surface px-4">
        <dl className="grid gap-x-8 md:grid-cols-[repeat(3,auto)]">
          {facts.map(([key, value]) => (
            <div key={key} className="flex min-h-11 items-center justify-between gap-4">
              <dt>{t(key)}</dt>
              <dd className="font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {projection.missing.length > 0 ? (
          <details className="border-t">
            <summary className="min-h-11 cursor-pointer py-2.5">
              {t("missing")}
              <span className="ml-2 font-bold tabular-nums">
                {t("missingCount", { count: projection.missing.length })}
              </span>
            </summary>
            <ul className="grid gap-x-8 pb-3 text-sm md:grid-cols-2">
              {projection.missing.map((id) => {
                const course = byId.get(id)!;
                return (
                  <li key={id}>
                    {t("option", { code: course.code, course: localized(course.name, locale), sks: course.sks })}
                  </li>
                );
              })}
            </ul>
          </details>
        ) : (
          <p className="flex min-h-11 items-center justify-between gap-4 border-t">
            {t("missing")}
            <span className="font-bold">{t("missingCount", { count: 0 })}</span>
          </p>
        )}
      </div>
    </section>
  );
}

type SemesterProps = {
  semester: PlannedSemester;
  entryYear: number;
  byId: Named;
  canEdit: boolean;
  /** The semesters a course can be moved to. */
  targets: readonly number[];
  onUpdate: (courseId: string, values: Partial<PlanEntry>) => void;
  onRemove: (courseId: string) => void;
  children: React.ReactNode;
};

function Semester({ semester, entryYear, byId, canEdit, targets, onUpdate, onRemove, children }: SemesterProps) {
  const t = useTranslations("plan");
  const names = useTranslations("semester");
  const format = useFormatter();
  const locale = useLocale();
  const { semester: number, term, isCurrent, courses, sks, limit, filled } = semester;
  const year = academicYearLabel(entryYear + Math.floor((number - 1) / 2));
  const isShort = term === "antara";
  const isOver = !isCurrent && sks > limit;
  const averages = semester.gpa !== null &&
    semester.cumulativeGpa !== null && {
      ips: format.number(semester.gpa, TWO_DECIMALS),
      ipk: format.number(semester.cumulativeGpa, TWO_DECIMALS),
      filled,
      count: courses.length,
    };
  const nameOf = (id: string) => localized(byId.get(id)?.name ?? null, locale);
  const describe = (problem: PlanProblem) => {
    switch (problem.code) {
      case "not_offered":
        return t("problems.not_offered", { term });
      case "prerequisite_missing":
        return t("problems.prerequisite_missing", { courses: problem.courseIds.map(nameOf).join(", ") });
      case "internship_requirements":
        return t("problems.internship_requirements", { need: problem.need });
      default:
        return t(`problems.${problem.code}`);
    }
  };

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`semester-${number}`}>
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id={`semester-${number}`} className="text-lg font-bold">
            {isShort ? names("name", { term: names("terms.antara"), year }) : t("semester", { number })}
          </h2>
          <p className={isOver ? "font-bold text-destructive tabular-nums" : "font-bold tabular-nums"}>
            {isCurrent ? t("totalNow", { sks }) : t("total", { sks, limit })}
          </p>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm text-muted-foreground">
          <p>{isShort ? t("shortNote") : names("name", { term: names(`terms.${term}`), year })}</p>
          {averages ? (
            <p className="tabular-nums">{t(filled === courses.length ? "averages" : "averagesPart", averages)}</p>
          ) : null}
        </div>
        {isCurrent ? (
          <p className="max-w-[70ch] text-sm">{t(!canEdit ? "nowAdvisor" : isShort ? "nowShort" : "now")}</p>
        ) : null}
        {isOver ? <p className="text-sm font-medium text-destructive">{t("tooMany", { limit })}</p> : null}
      </div>
      {courses.length === 0 ? (
        <p className="text-muted-foreground">{t("nothing")}</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-md border bg-surface">
          {courses.map(({ course, expected, problems }) => {
            const name = nameOf(course.id);
            return (
              <li key={course.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium">{name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {t("line", { code: byId.get(course.id)!.code, sks: course.sks })}
                  </p>
                  {problems.map((problem) => (
                    <p key={problem.code} className="text-sm font-medium text-destructive">
                      {describe(problem)}
                    </p>
                  ))}
                </div>
                {canEdit ? (
                  <div className="flex items-end gap-2">
                    {isCurrent ? null : (
                      <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm md:w-24 md:flex-none">
                        <span aria-hidden>{t("move")}</span>
                        <Select
                          aria-label={t("moveLabel", { course: name })}
                          value={number}
                          onChange={(event) => onUpdate(course.id, { semester: Number(event.target.value) })}
                        >
                          {targets.map((target) => (
                            <option key={target}>{target}</option>
                          ))}
                        </Select>
                      </label>
                    )}
                    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm md:w-36 md:flex-none">
                      <span aria-hidden>{t("expected")}</span>
                      <Select
                        aria-label={t("expectedLabel", { course: name })}
                        value={expected ?? ""}
                        onChange={(event) =>
                          onUpdate(course.id, { expected: (event.target.value || null) as Letter | null })
                        }
                      >
                        <option value="">{t("unknown")}</option>
                        {GRADE_SCALE.map(({ letter }) => (
                          <option key={letter}>{letter}</option>
                        ))}
                      </Select>
                    </label>
                    {isCurrent ? null : (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("removeLabel", { course: name })}
                        onClick={() => onRemove(course.id)}
                      >
                        <X aria-hidden />
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="text-sm tabular-nums">
                    <span className="text-muted-foreground">{t("expected")}</span>{" "}
                    <span className="font-bold">{expected ?? t("unknown")}</span>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {children}
    </section>
  );
}

type AddProps = { semester: number; courses: readonly NamedCourse[]; onAdd: (courseId: string) => void };

function AddCourse({ semester, courses, onAdd }: AddProps) {
  const t = useTranslations("plan");
  const locale = useLocale();
  const [courseId, setCourseId] = useState("");
  const groups = [
    { key: "offered", courses: courses.filter((course) => isOfferedIn(course, semester)) },
    { key: "notOffered", courses: courses.filter((course) => !isOfferedIn(course, semester)) },
  ] as const;
  // It may have been added to another semester since.
  const selected = courses.some(({ id }) => id === courseId) ? courseId : "";

  return (
    <form
      className="flex max-w-xl items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (selected) onAdd(selected);
        setCourseId("");
      }}
    >
      <div className="min-w-0 flex-1">
        <Select
          aria-label={t("addLabel", { number: semester })}
          value={selected}
          onChange={(event) => setCourseId(event.target.value)}
        >
          <option value="">{t("addPick")}</option>
          {groups.map((group) =>
            group.courses.length === 0 ? null : (
              <optgroup key={group.key} label={t(group.key)}>
                {group.courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {t("option", { code: course.code, course: localized(course.name, locale), sks: course.sks })}
                  </option>
                ))}
              </optgroup>
            ),
          )}
        </Select>
      </div>
      <Button type="submit" variant="outline" disabled={!selected}>
        {t("add")}
      </Button>
    </form>
  );
}
