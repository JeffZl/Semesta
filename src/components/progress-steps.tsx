import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

import type { StepState } from "@/lib/academic/thesis";
import { cn } from "@/lib/utils";

export type ProgressStep = { key: string; label: string; state: StepState; detail?: React.ReactNode };

/** Large session cells under each other: filled when done, outlined for the current one, dashed for later. */
const CELL: Record<StepState, string> = {
  done: "bg-present text-status-foreground",
  current: "border-2 border-primary bg-surface",
  upcoming: "border border-dashed border-muted-foreground",
};

type Props = {
  label: string;
  steps: readonly ProgressStep[];
  /** False for requirements that can be met in any order. They get no line between them. */
  isSequence?: boolean;
};

/** Steps that follow each other. The state is also written for screen readers, never color alone. */
export function ProgressSteps({ label, steps, isSequence = true }: Props) {
  const t = useTranslations("progress");
  const List = isSequence ? "ol" : "ul";
  return (
    <List aria-label={label} className="flex flex-col">
      {steps.map(({ key, label: name, state, detail }, index) => (
        <li
          key={key}
          aria-current={state === "current" ? "step" : undefined}
          className="relative flex gap-3 pb-5 last:pb-0"
        >
          {isSequence && index < steps.length - 1 ? (
            <span
              aria-hidden
              className={cn(
                "absolute top-6 bottom-0 left-3 -ml-px w-0.5",
                state === "done" ? "bg-present" : "bg-border",
              )}
            />
          ) : null}
          <span
            aria-hidden
            className={cn("flex size-6 shrink-0 items-center justify-center rounded-cell", CELL[state])}
          >
            {state === "done" ? <Check className="size-4" strokeWidth={3} /> : null}
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                state === "current" ? "font-bold" : state === "done" ? "font-medium" : "text-muted-foreground",
              )}
            >
              {name}
              <span className="sr-only">{t(state)}</span>
            </p>
            {detail ? <div className="text-sm text-muted-foreground">{detail}</div> : null}
          </div>
        </li>
      ))}
    </List>
  );
}
