"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { assignSeats } from "./actions";
import type { ExamType } from "./queries";

export function SeatsButton({ semesterId, type }: { semesterId: string; type: ExamType }) {
  const t = useTranslations("exams");
  // Undefined before the first try, and null when it failed.
  const [count, setCount] = useState<number | null>();
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        disabled={isPending}
        onClick={() => startTransition(async () => setCount(await assignSeats({ semesterId, type })))}
      >
        {t("assign")}
      </Button>
      <p className="max-w-[70ch] text-sm text-muted-foreground">{t("assignHint")}</p>
      <p role="status" className="font-medium empty:hidden">
        {typeof count === "number" ? t("assigned", { count }) : null}
      </p>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {count === null ? t("error") : null}
      </p>
    </div>
  );
}
