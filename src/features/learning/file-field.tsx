"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormField } from "@/components/ui/form-field";
import { ACCEPTED_FILES } from "@/lib/files/file-types";

type Props = {
  label: string;
  hint?: string;
  /** Which files are welcome, when it is not the usual list. */
  types?: string;
  accept?: string;
  error?: string | null;
  onChange: (file: File | null) => void;
};

/** The browser's own file field speaks the browser's language, so it lies invisibly over a translated one. */
export function FileField({ label, hint, types, accept = ACCEPTED_FILES, error, onChange }: Props) {
  const t = useTranslations("learning.form");
  const [name, setName] = useState("");
  return (
    <FormField
      label={label}
      error={error}
      hint={[hint, types ?? t("fileHint"), t("demoFile")].filter(Boolean).join(" ")}
    >
      {(control) => (
        <div className="relative flex min-h-11 items-center gap-3 rounded-md border border-muted-foreground bg-surface p-1.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-aria-invalid:border-destructive">
          <span aria-hidden className="shrink-0 rounded-md border bg-background px-3 py-1 text-sm font-medium">
            {t("chooseFile")}
          </span>
          <span className="min-w-0 truncate text-muted-foreground">{name || t("noFile")}</span>
          <input
            type="file"
            accept={accept}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            {...control}
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              setName(file?.name ?? "");
              onChange(file);
            }}
          />
        </div>
      )}
    </FormField>
  );
}
