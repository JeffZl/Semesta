"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Select } from "@/components/ui/select";

import { chooseChild } from "./actions";

type Props = { label: string; value: string; options: readonly { value: string; label: string }[] };

/** Shows another child on this page, and on every other page after it. */
export function ChildSelect({ label, value, options }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <Select
      aria-label={label}
      value={value}
      aria-busy={isPending}
      disabled={isPending}
      onChange={(event) => {
        const id = event.target.value;
        startTransition(async () => {
          await chooseChild(id);
          router.refresh();
        });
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
