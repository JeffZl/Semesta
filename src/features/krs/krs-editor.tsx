"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";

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
import { closeWithPage } from "@/components/use-saving";
import { localized } from "@/i18n/localized";
import type { Attempt } from "@/lib/academic/grades";
import { canWait, courseStanding, krsProblems, type CourseStanding, type KrsProblem } from "@/lib/academic/krs";
import { cn } from "@/lib/utils";

import { joinWaitlist, leaveWaitlist, saveKrs, submitKrs, type KrsResult } from "./actions";
import { MeetingTime } from "./meeting-time";
import { MiniWeekGrid } from "./mini-week-grid";
import type { CourseNames, OfferedClass } from "./types";

type Props = {
  offer: readonly OfferedClass[];
  names: CourseNames;
  attempts: readonly Attempt[];
  limit: number;
  /** A semester antara is only for retakes. */
  isShort: boolean;
  chosenIds: readonly string[];
  advisorName: string | null;
  /** The registration fee comes first. Choosing already works. */
  isBlocked: boolean;
};
type Failure = Extract<KrsResult, { ok: false }>;

/** Failed courses first, then this semester, then grades to improve. Passed courses are folded away. */
const GROUPS = [
  { key: "must_retake", standings: ["must_retake", "can_retake"], hint: "must_retakeHint" },
  { key: "new", standings: ["new"], hint: null },
  { key: "can_improve", standings: ["can_improve"], hint: "can_improveHint" },
] as const satisfies readonly { key: string; standings: readonly CourseStanding[]; hint: string | null }[];

/** Chooses classes. Every change is saved as a draft, and the database checks every rule again on submit. */
export function KrsEditor({ offer, names, attempts, limit, isShort, chosenIds, advisorName, isBlocked }: Props) {
  const t = useTranslations("krs");
  const errors = useTranslations("errors.krs");
  const locale = useLocale();
  const [ids, setIds] = useState(() => chosenIds.filter((id) => offer.some((item) => item.id === id)));
  const [failure, setFailure] = useState<Failure>();
  const [hasSaved, setHasSaved] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const chosen = offer.filter(({ id }) => ids.includes(id));
  const total = chosen.reduce((sum, { sks }) => sum + sks, 0);
  const nameOf = (classId: string) => localized(offer.find(({ id }) => id === classId)?.name ?? null, locale);
  // Choosing another class of the same course replaces the first one.
  const problemsOf = (item: OfferedClass) =>
    krsProblems(item, {
      attempts,
      limit,
      isShort,
      chosen: chosen.filter(({ courseId }) => courseId !== item.courseId),
    });
  const canSubmit = !isBlocked && chosen.length > 0 && chosen.every((item) => problemsOf(item).length === 0);

  const change = (next: string[]) => {
    setIds(next);
    setFailure(undefined);
    startSaving(async () => {
      const result = await saveKrs(next);
      if (result.ok) setHasSaved(true);
      else setFailure(result);
    });
  };
  const add = (item: OfferedClass) =>
    change([...chosen.filter(({ courseId }) => courseId !== item.courseId).map(({ id }) => id), item.id]);
  const remove = (item: OfferedClass) => change(ids.filter((id) => id !== item.id));

  const queue = (action: () => Promise<KrsResult>) => {
    setFailure(undefined);
    startSaving(async () => {
      const result = await action();
      if (!result.ok) setFailure(result);
    });
  };

  const describe = (problem: KrsProblem): string => {
    switch (problem.code) {
      case "prerequisite_missing":
        return t("problems.prerequisite_missing", {
          courses: problem.courseIds.map((id) => localized(names[id] ?? null, locale)).join(", "),
        });
      case "clash":
        return t("problems.clash", { course: nameOf(problem.classId) });
      case "internship_requirements":
        return t("problems.internship_requirements", { need: problem.need });
      case "over_limit":
        return t("problems.over_limit", { total: problem.total, limit: problem.limit });
      default:
        return t(`problems.${problem.code}`);
    }
  };
  const classesWith = (standings: readonly CourseStanding[]) =>
    offer.filter((item) => standings.includes(courseStanding(item, attempts)));
  const passed = classesWith(["passed"]);

  const row = (item: OfferedClass) => {
    const problems = problemsOf(item);
    return (
      <ClassRow
        key={item.id}
        item={item}
        isChosen={ids.includes(item.id)}
        isSwap={chosen.some(({ courseId, id }) => courseId === item.courseId && id !== item.id)}
        canJoin={canWait(problems)}
        isBusy={isSaving}
        problems={problems.map((problem) => ({ code: problem.code, text: describe(problem) }))}
        onAdd={() => add(item)}
        onRemove={() => remove(item)}
        onJoin={() => queue(() => joinWaitlist({ classId: item.id, choices: ids }))}
        onLeave={() => queue(() => leaveWaitlist(item.id))}
      />
    );
  };
  const submit = <SubmitDialog {...{ chosen, total, canSubmit, advisorName, setFailure }} />;
  const message = failure ? (
    <p role="alert" className="text-sm text-destructive">
      {failure.classId && nameOf(failure.classId)
        ? errors("inClass", { course: nameOf(failure.classId), message: errors(failure.code) })
        : errors(failure.code)}
    </p>
  ) : null;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-8">
        {GROUPS.map(({ key, standings, hint }) => {
          const classes = classesWith(standings);
          return classes.length === 0 ? null : (
            <section key={key} className="flex flex-col gap-3">
              <div>
                <h2 className="text-lg font-bold">{t(`groups.${key}`)}</h2>
                {hint ? <p className="text-sm text-muted-foreground">{t(`groups.${hint}`)}</p> : null}
              </div>
              <ul className="divide-y overflow-hidden rounded-md border bg-surface">{classes.map(row)}</ul>
            </section>
          );
        })}
        {passed.length > 0 ? (
          <details>
            <summary className="min-h-11 cursor-pointer py-2.5 font-medium">
              {t("groups.passedCount", { count: passed.length })}
            </summary>
            <ul className="divide-y overflow-hidden rounded-md border bg-surface">{passed.map(row)}</ul>
          </details>
        ) : null}
      </div>

      <section
        id="krs-chosen"
        className="flex min-w-0 scroll-mt-20 flex-col gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)]"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-lg font-bold">{t("chosen")}</h2>
          <p className={cn("font-bold tabular-nums", total > limit && "text-destructive")}>
            {t("total", { total, limit })}
          </p>
        </div>
        {/* On desktops only this part scrolls, so the total and the button stay in view. */}
        <div className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto">
          {chosen.length === 0 ? (
            <p className="text-muted-foreground">
              {t(classesWith(["must_retake"]).length > 0 ? "chosenEmpty" : "chosenEmptyNew")}
            </p>
          ) : (
            <ul className="divide-y overflow-hidden rounded-md border bg-surface">
              {chosen.map((item) => {
                const problems = problemsOf(item);
                const label = { course: localized(item.name, locale), section: item.section };
                return (
                  <li key={item.id} className="flex items-start gap-2 py-2 pl-3">
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium">{label.course}</p>
                      <p className="text-muted-foreground">
                        {t("chosenLine", { section: item.section, sks: item.sks })}
                      </p>
                      <div className="text-muted-foreground">
                        <MeetingTime meetings={item.meetings} />
                      </div>
                      {problems.map((problem) => (
                        <p key={problem.code} className="font-medium text-destructive">
                          {describe(problem)}
                        </p>
                      ))}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("removeLabel", label)}
                      onClick={() => remove(item)}
                    >
                      <X aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          <MiniWeekGrid classes={chosen} />
        </div>
        {chosen.length > 0 && !canSubmit ? <p className="text-sm">{t("fixFirst")}</p> : null}
        {message}
        <div className="flex items-center justify-between gap-4 max-lg:hidden">
          <SaveState isSaving={isSaving} hasSaved={hasSaved && !failure} />
          {submit}
        </div>
      </section>

      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 -mx-4 flex items-center justify-between gap-4 border-t bg-surface px-4 py-2 md:bottom-0 md:-mx-8 md:px-8 lg:hidden">
        <div className="min-w-0">
          <a href="#krs-chosen" className="flex min-h-11 flex-col justify-center text-sm">
            <span className={cn("text-base font-bold tabular-nums", total > limit && "text-destructive")}>
              {t("total", { total, limit })}
            </span>
            <span className="underline underline-offset-4">{t("seeChosen")}</span>
          </a>
          <SaveState isSaving={isSaving} hasSaved={hasSaved && !failure} isHidden />
        </div>
        {submit}
      </div>
    </div>
  );
}

function SaveState({ isSaving, hasSaved, isHidden }: { isSaving: boolean; hasSaved: boolean; isHidden?: boolean }) {
  const t = useTranslations("krs");
  return (
    <p role="status" className={cn("text-sm text-muted-foreground", isHidden && "sr-only")}>
      {isSaving ? t("saving") : hasSaved ? t("saved") : null}
    </p>
  );
}

type RowProps = {
  item: OfferedClass;
  isChosen: boolean;
  isSwap: boolean;
  /** Only a seat is missing. */
  canJoin: boolean;
  isBusy: boolean;
  problems: readonly { code: KrsProblem["code"]; text: string }[];
  onAdd: () => void;
  onRemove: () => void;
  onJoin: () => void;
  onLeave: () => void;
};

function ClassRow({ item, isChosen, isSwap, canJoin, isBusy, problems, ...actions }: RowProps) {
  const t = useTranslations("krs");
  const locale = useLocale();
  const reasons = useId();
  const label = { course: localized(item.name, locale), section: item.section };
  // A clash can be put in the plan, so the week grid shows it. Everything else stays blocked.
  const isFull = problems.some(({ code }) => code === "class_full");
  const isBlocked = problems.some(({ code }) => code !== "clash");

  return (
    <li className={cn("flex flex-col gap-3 p-4 md:flex-row md:items-center", isChosen && "bg-background")}>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{label.course}</p>
        <p className="text-sm text-muted-foreground">
          {t("classLine", { code: item.code, section: item.section, sks: item.sks })}
        </p>
        <div className="text-sm">
          <MeetingTime meetings={item.meetings} />
        </div>
        <p className="text-sm text-muted-foreground">
          {item.lecturerName}
          {item.room ? `, ${item.room}` : null}
        </p>
        <p className="text-sm text-muted-foreground tabular-nums empty:hidden">
          {isFull ? null : t("seatsLeft", { count: Math.max(0, item.capacity - item.taken - (isChosen ? 1 : 0)) })}
        </p>
        <div id={reasons}>
          {problems.map(({ code, text }) => (
            <p key={code} className="text-sm font-medium text-destructive">
              {text}
            </p>
          ))}
          {isFull && !isChosen ? <QueueState item={item} isSwap={isSwap} /> : null}
        </div>
        {item.hasSyllabus ? (
          <Link
            href={`/student/krs/${item.id}`}
            aria-label={t("syllabusLabel", label)}
            className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
          >
            {t("syllabus")}
          </Link>
        ) : null}
      </div>
      {isChosen ? (
        <Button variant="outline" aria-label={t("removeLabel", label)} onClick={actions.onRemove}>
          {t("remove")}
        </Button>
      ) : item.place !== null && isFull ? (
        <Button
          variant="outline"
          disabled={isBusy}
          aria-label={t("queue.leaveLabel", label)}
          aria-describedby={reasons}
          onClick={actions.onLeave}
        >
          {t("queue.leave")}
        </Button>
      ) : canJoin && !isSwap ? (
        <Button
          variant="outline"
          disabled={isBusy}
          aria-label={t("queue.joinLabel", label)}
          aria-describedby={reasons}
          onClick={actions.onJoin}
        >
          {t("queue.join")}
        </Button>
      ) : (
        <Button
          variant="outline"
          disabled={isBlocked}
          aria-label={t(isSwap ? "swapLabel" : "pickLabel", label)}
          aria-describedby={problems.length > 0 ? reasons : undefined}
          onClick={actions.onAdd}
        >
          {t(isSwap ? "swap" : "pick")}
        </Button>
      )}
    </li>
  );
}

/** Under a full class: how long the queue is, or this student's own place in it. */
function QueueState({ item, isSwap }: Pick<RowProps, "item" | "isSwap">) {
  const t = useTranslations("krs.queue");
  if (item.place === null) {
    return (
      <p className="text-sm text-muted-foreground tabular-nums">
        {t("waiting", { count: item.waiting })}
        {isSwap ? <span className="block">{t("swapFirst")}</span> : null}
      </p>
    );
  }
  return (
    <p className="text-sm tabular-nums">
      <span className="font-medium">{t("place", { place: item.place, waiting: item.waiting })}</span>
      <span className="block text-muted-foreground">{t("submitFirst")}</span>
    </p>
  );
}

type SubmitProps = {
  chosen: readonly OfferedClass[];
  total: number;
  canSubmit: boolean;
  advisorName: string | null;
  setFailure: (failure: Failure | undefined) => void;
};

function SubmitDialog({ chosen, total, canSubmit, advisorName, setFailure }: SubmitProps) {
  const t = useTranslations("krs");
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const confirm = () =>
    startTransition(async () => {
      const result = await submitKrs(chosen.map(({ id }) => id));
      closeWithPage(() => setIsOpen(false));
      setFailure(result.ok ? undefined : result);
    });

  return (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogTrigger asChild>
        <Button disabled={!canSubmit}>{t("submit")}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{t("submitTitle")}</AlertDialogTitle>
        <AlertDialogDescription>
          {t("submitBody", { count: chosen.length, sks: total, advisor: advisorName ?? t("advisorFallback") })}
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("back")}</AlertDialogCancel>
          <Button disabled={isPending} onClick={confirm}>
            {t("submit")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
