import {
  Award,
  BookOpen,
  ClipboardList,
  GraduationCap,
  Palmtree,
  PencilLine,
  Presentation,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { Database } from "@/lib/supabase/database.types";

export type CalendarKind = Database["public"]["Enums"]["calendar_kind"];

/** Nine kinds share the existing colors, so each one also has its own icon and a written label. */
export const KINDS = {
  registration: { icon: Wallet, text: "text-excused", bar: "bg-excused text-status-foreground" },
  krs: { icon: ClipboardList, text: "text-excused", bar: "bg-excused text-status-foreground" },
  lectures: { icon: BookOpen, text: "text-muted-foreground", bar: "bg-border text-foreground" },
  uts: { icon: PencilLine, text: "text-late", bar: "bg-late text-status-foreground" },
  uas: { icon: PencilLine, text: "text-late", bar: "bg-late text-status-foreground" },
  grades: { icon: Award, text: "text-present", bar: "bg-present text-status-foreground" },
  thesis_defense: { icon: Presentation, text: "text-present", bar: "bg-present text-status-foreground" },
  graduation: { icon: GraduationCap, text: "text-present", bar: "bg-present text-status-foreground" },
  holiday: { icon: Palmtree, text: "text-absent", bar: "bg-absent text-status-foreground" },
} as const satisfies Record<CalendarKind, { icon: LucideIcon; text: string; bar: string }>;

export const CALENDAR_KINDS = Object.keys(KINDS) as CalendarKind[];
