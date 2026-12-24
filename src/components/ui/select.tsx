import { ChevronDown } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

/** The device's own select, because it works best on phones and with screen readers. */
function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="relative flex min-w-0">
      <select
        data-slot="select"
        className={cn(
          "h-11 w-full min-w-0 appearance-none truncate rounded-md border border-muted-foreground bg-surface pr-10 pl-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 aria-invalid:border-destructive",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-3 right-3 size-5 text-muted-foreground" />
    </span>
  );
}

export { Select };
