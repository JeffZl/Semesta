import { useId } from "react";

import { cn } from "@/lib/utils";

type ControlProps = { id: string; "aria-invalid": boolean; "aria-describedby": string };

type Props = {
  label: string;
  hint?: string;
  error?: string | null;
  className?: string;
  children: (control: ControlProps) => React.ReactNode;
};

/** A label, a control, and its error, connected for screen readers. */
export function FormField({ label, hint, error, className, children }: Props) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": `${id}-note` })}
      <p id={`${id}-note`} className={cn("text-sm empty:hidden", error ? "text-destructive" : "text-muted-foreground")}>
        {error ?? hint}
      </p>
    </div>
  );
}
