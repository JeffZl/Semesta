"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Select } from "@/components/ui/select";

type Props = { label: string; value: string; options: readonly { value: string; label: string; href: string }[] };

/** A select that opens another version of the page, such as another semester. */
export function LinkSelect({ label, value, options }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Select
      aria-label={label}
      value={value}
      aria-busy={isPending}
      onChange={(event) => {
        const href = options.find((option) => option.value === event.target.value)?.href;
        if (href) startTransition(() => router.push(href, { scroll: false }));
      }}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  );
}
