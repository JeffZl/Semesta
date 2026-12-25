"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { LearningError, LearningResult } from "@/features/learning/schemas";

type Props = {
  children: React.ReactNode;
  /** For screen readers, when the page has several buttons with the same text. */
  name?: string;
  variant?: "default" | "outline";
  action: () => Promise<LearningResult>;
};

/** A button that runs a server action at once, and shows below it why that failed. */
export function RunButton({ children, name, variant = "default", action }: Props) {
  const errors = useTranslations("errors.learning");
  const [error, setError] = useState<LearningError>();
  const [isPending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant={variant}
        aria-label={name}
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await action();
            setError(result.ok ? undefined : result.code);
          })
        }
      >
        {children}
      </Button>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error ? errors(error) : null}
      </p>
    </div>
  );
}
