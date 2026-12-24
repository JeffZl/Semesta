"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

type Option<T extends string> = { value: T; label: string; lang?: string };

type Props<T extends string> = {
  label: string;
  options: readonly Option<T>[];
  /** Undefined while the current value is not known yet. */
  value: T | undefined;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
};

/** A small set of choices that are all visible. Built on radio buttons, so arrow keys work. */
export function SegmentedControl<T extends string>({ label, options, value, onChange, disabled, className }: Props<T>) {
  const name = useId();

  return (
    <fieldset disabled={disabled} className={cn("min-w-0", className)}>
      <legend className="sr-only">{label}</legend>
      <div className="inline-flex max-w-full rounded-md border bg-surface">
        {options.map((option) => (
          <label
            key={option.value}
            lang={option.lang}
            className={cn(
              "relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md px-3 text-center text-sm text-muted-foreground transition-colors duration-150",
              "hover:text-foreground has-checked:bg-primary has-checked:font-medium has-checked:text-primary-foreground",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              "has-disabled:cursor-default",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="absolute inset-0 cursor-pointer appearance-none rounded-md outline-none"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
