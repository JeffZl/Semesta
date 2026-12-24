"use client";

import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { DEMO_LOGINS, type DemoLogin } from "@/lib/demo/accounts";

import { loginToDemo } from "./actions";
import type { AuthError } from "./schemas";

/** Compact buttons show only the role, for the switcher in the header. */
export function DemoLoginButtons({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("demo");
  const errors = useTranslations("errors.auth");
  const [chosen, setChosen] = useState<DemoLogin>();
  const [error, setError] = useState<AuthError>();
  const [isPending, startTransition] = useTransition();

  const choose = (key: DemoLogin) => {
    setChosen(key);
    setError(undefined);
    startTransition(async () => {
      const result = await loginToDemo(key);
      if (result && !result.ok) setError(result.code);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {DEMO_LOGINS.map((key, index) => {
        const account = t(`accounts.${key}`);
        return (
          <Button
            key={key}
            variant={index === 0 && !compact ? "default" : "outline"}
            disabled={isPending}
            onClick={() => choose(key)}
            className="w-full justify-start"
          >
            {compact ? account : t("tryAs", { account })}
            {isPending && chosen === key ? <LoaderCircle aria-hidden className="ml-auto animate-spin" /> : null}
          </Button>
        );
      })}
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error ? errors(error) : null}
      </p>
    </div>
  );
}
