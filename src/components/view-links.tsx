import Link from "next/link";

import { cn } from "@/lib/utils";

type Props = {
  label: string;
  current: string;
  options: readonly { value: string; label: string; href: string }[];
  className?: string;
};

/** Switches between views that each have their own address. */
export function ViewLinks({ label, current, options, className }: Props) {
  return (
    <nav aria-label={label} className={cn("flex rounded-md border bg-surface", className)}>
      {options.map((option) => (
        <Link
          key={option.value}
          href={option.href}
          scroll={false}
          aria-current={option.value === current ? "true" : undefined}
          className="flex min-h-11 items-center rounded-md px-4 text-sm text-muted-foreground aria-[current=true]:bg-primary aria-[current=true]:font-medium aria-[current=true]:text-primary-foreground"
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
