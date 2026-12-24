import { cn } from "@/lib/utils";

import { ITEMS, type NavKey } from "./navigation";

/** Always next to a label, so it is hidden from screen readers. */
export function NavIcon({ name, className }: { name: NavKey; className?: string }) {
  const { icon: Icon } = ITEMS[name];
  return <Icon aria-hidden className={cn("size-5 shrink-0", className)} />;
}
