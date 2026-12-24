import * as React from "react";
import { useId } from "react";

type Props = Omit<React.ComponentProps<"input">, "type"> & { label: string; hint?: string };

/** A checkbox whose whole row can be pressed. */
export function CheckboxField({ label, hint, ...props }: Props) {
  const id = useId();
  return (
    <div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          aria-describedby={hint ? id : undefined}
          className="size-5 shrink-0 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          {...props}
        />
        {label}
      </label>
      {hint ? (
        <p id={id} className="pl-8 text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
