"use client";

import { Check, Clock, X } from "lucide-react";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import { TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { cn } from "@/lib/utils";

import { checkIn, simulateScan } from "./actions";
import type { CheckInResult } from "./check-in";
import type { ScanTarget } from "./types";
import { Scanner, type CameraProblem } from "./scanner";

type Stage =
  | { name: "starting" | "scanning" | "checking" }
  | { name: "camera"; problem: CameraProblem }
  | { name: "result"; result: CheckInResult };

type Props = {
  canSimulate: boolean;
  /** When someone came here from an event, a wisuda, or the PKKMB. The scanner itself reads every code of Semesta. */
  target?: ScanTarget & { title: string };
  /** Where to go afterwards. */
  doneHref: string;
};

/** Opens the camera at once, and then answers on the whole screen: present, late, or why not. */
export function ScanScreen({ canSimulate, target, doneHref }: Props) {
  const t = useTranslations("scan");
  const [stage, setStage] = useState<Stage>({ name: "starting" });

  const send = useCallback(async (ask: () => Promise<CheckInResult>) => {
    setStage({ name: "checking" });
    try {
      setStage({ name: "result", result: await ask() });
    } catch {
      setStage({ name: "result", result: { ok: false, code: "unavailable" } });
    }
  }, []);
  const onStart = useCallback(() => setStage({ name: "scanning" }), []);
  const onRead = useCallback((text: string) => void send(() => checkIn(text)), [send]);
  const onProblem = useCallback((problem: CameraProblem) => setStage({ name: "camera", problem }), []);
  const restart = () => setStage({ name: "starting" });

  if (stage.name === "result")
    return <Result result={stage.result} kind={target?.kind} doneHref={doneHref} onRetry={restart} />;
  const isCameraOn = stage.name === "starting" || stage.name === "scanning";

  return (
    <div className="mx-auto flex w-full max-w-120 flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold">{t(target ? `${target.kind}Title` : "title")}</h1>
        {target ? <p className="text-muted-foreground">{target.title}</p> : null}
      </div>
      {stage.name === "camera" ? (
        <div role="alert" className="flex flex-col items-start gap-4 rounded-md border bg-surface p-4">
          <p>{t(stage.problem)}</p>
          <Button variant="outline" onClick={restart}>
            {t("retry")}
          </Button>
        </div>
      ) : (
        <>
          <div className="aspect-square max-h-[55dvh] w-full overflow-hidden rounded-md bg-black">
            {isCameraOn ? <Scanner label={t("aim")} onStart={onStart} onRead={onRead} onProblem={onProblem} /> : null}
          </div>
          <p role="status" className="text-center">
            {t(stage.name === "scanning" ? "aim" : stage.name)}
          </p>
        </>
      )}
      {canSimulate ? (
        <div className="flex flex-col items-center gap-2 border-t pt-4 text-center">
          <Button
            variant="outline"
            disabled={stage.name === "checking"}
            onClick={() => void send(() => simulateScan(target && { kind: target.kind, id: target.id }))}
          >
            {t("simulate")}
          </Button>
          <p className="text-sm text-muted-foreground">{t(target ? "simulateEventHint" : "simulateHint")}</p>
        </div>
      ) : null}
    </div>
  );
}

const LOOK = {
  present: { icon: Check, color: "bg-present text-status-foreground" },
  late: { icon: Clock, color: "bg-late text-status-foreground" },
  excused: { icon: Check, color: "bg-excused text-status-foreground" },
  absent: { icon: X, color: "bg-absent text-status-foreground" },
} as const;

const BACK = { event: "backToEvent", ceremony: "backToCeremony", orientation: "backToOrientation" } as const;

type ResultProps = {
  result: CheckInResult;
  kind: ScanTarget["kind"] | undefined;
  doneHref: string;
  onRetry: () => void;
};

function Result({ result, kind, doneHref, onRetry }: ResultProps) {
  const t = useTranslations("scan");
  const errors = useTranslations("errors.attendance");
  const format = useFormatter();
  const locale = useLocale();
  const { icon: Icon, color } = result.ok ? LOOK[result.status] : LOOK.absent;

  return (
    <div className={cn("fixed inset-0 z-50 overflow-y-auto", color)}>
      <div role="alert" className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
        <Icon
          aria-hidden
          strokeWidth={2.5}
          className="size-28 animate-[check-in_400ms_cubic-bezier(0.2,1.4,0.4,1)] motion-reduce:animate-none"
        />
        <h1 className="text-xl font-bold">{t(result.ok ? result.status : "failed")}</h1>
        {result.ok ? (
          <p className="text-lg">
            {result.kind === "event" || result.kind === "orientation"
              ? result.title
              : result.kind === "ceremony"
                ? t("seat", { number: result.seat })
                : t("line", {
                    course: localized(result.course, locale),
                    section: result.section,
                    number: result.number,
                  })}
            {result.checkedInAt ? (
              <span className="block tabular-nums">
                {t("at", { time: format.dateTime(new Date(result.checkedInAt), TIME) })}
              </span>
            ) : null}
            {result.isNew ? null : <span className="mt-3 block text-base">{t("already")}</span>}
            {result.kind === "orientation" && result.hasCertificate ? (
              <span className="mt-3 block text-base">{t("orientationDone")}</span>
            ) : null}
          </p>
        ) : (
          <p className="max-w-[40ch] text-lg">{errors(result.code)}</p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {result.ok ? null : (
            <Button variant="outline" className="border-transparent text-foreground" onClick={onRetry}>
              {t("again")}
            </Button>
          )}
          <Button asChild variant="outline" className="border-transparent text-foreground">
            <Link href={doneHref}>{t(kind ? BACK[kind] : "done")}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
